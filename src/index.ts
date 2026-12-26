import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { sign, verify } from 'hono/jwt';
import { neon } from '@neondatabase/serverless';

type BaseRole = 'agent' | 'qa' | 'manager' | 'admin';

type Env = {
    DATABASE_URL: string;
    JWT_SECRET: string;
};

type SessionUser = {
    id: string;
    name: string;
    username?: string;
    ohrid?: string;
    email: string;
    role: string;
    base_role?: BaseRole;
    role_label?: string;
};

type Variables = {
    user: SessionUser & { base_role: BaseRole; role_label: string };
};

const USERNAME_RE = /^[a-z]+$/;
const OHRID_RE = /^\d{9,10}$/;
const BASE_ROLES: BaseRole[] = ['agent', 'qa', 'manager', 'admin'];

function slugifyRole(label: string): string {
    return label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Helper to verify session cookie and resolve live base_role & label from DB
async function requireAuth(c: any, next: any) {
    const token = getCookie(c, 'auth_token');
    if (!token) return c.json({ error: 'Unauthorized' }, 401);

    try {
        const payload = (await verify(token, c.env.JWT_SECRET, 'HS256')) as SessionUser;
        const sql = neon(c.env.DATABASE_URL);
        const rows = await sql`
          SELECT p.id, p.name, p.username, p.ohrid, p.email, p.role, r.base_role, r.label AS role_label
          FROM profiles p
          JOIN roles r ON r.slug = p.role
          WHERE p.id = ${payload.id}
          LIMIT 1
        `;
        if (rows.length === 0) {
            return c.json({ error: 'Account no longer exists' }, 401);
        }
        const u = rows[0];
        c.set('user', {
            id: u.id,
            name: u.name,
            username: u.username,
            ohrid: u.ohrid || '',
            email: u.email,
            role: u.role,
            base_role: u.base_role as BaseRole,
            role_label: u.role_label,
        });
        await next();
    } catch {
        return c.json({ error: 'Invalid or expired session' }, 401);
    }
}

// Helper to restrict routes to Managers and Admins (by base_role)
async function requireManager(c: any, next: any) {
    const user = c.get('user') as Variables['user'] | undefined;
    if (!user || (user.base_role !== 'manager' && user.base_role !== 'admin')) {
        return c.json({ error: 'Only Managers and Admins can perform this action' }, 403);
    }
    await next();
}

// Helper to restrict routes to QA, Managers, and Admins (by base_role)
async function requirePublisher(c: any, next: any) {
    const user = c.get('user') as Variables['user'] | undefined;
    if (!user || user.base_role === 'agent') {
        return c.json({ error: 'Only QA, Managers, and Admins can perform this action' }, 403);
    }
    await next();
}

// ------------------------------------------------------------------
// AUTH ROUTES
// ------------------------------------------------------------------

// Health check
app.get('/api/health', (c) => c.json({ status: 'ok' }));

// Login (supports email ID or lowercase username)
// Note: For production, replace plain comparison with bcrypt/Web Crypto PBKDF2
app.post('/api/auth/login', async (c) => {
    const body = await c.req.json<{ email?: string; identifier?: string; password: string }>();
    const identifier = (body.identifier || body.email || '').trim().toLowerCase();
    const password = body.password || '';
    if (!identifier || !password) {
        return c.json({ error: 'Email/username and password are required' }, 400);
    }

    const sql = neon(c.env.DATABASE_URL);
    const rows = await sql`
      SELECT p.id, p.name, p.username, p.ohrid, p.email, p.role, p.password_hash,
             r.base_role, r.label AS role_label
      FROM profiles p
      JOIN roles r ON r.slug = p.role
      WHERE LOWER(p.email) = ${identifier} OR p.username = ${identifier}
      LIMIT 1
    `;

    const user = rows[0];
    if (!user || user.password_hash !== password) {
        return c.json({ error: 'Invalid email/username or password' }, 401);
    }

    const sessionUser = {
        id: user.id,
        name: user.name,
        username: user.username,
        ohrid: user.ohrid || '',
        email: user.email,
        role: user.role,
        base_role: user.base_role as BaseRole,
        role_label: user.role_label,
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7, // 7 days
    };

    const token = await sign(sessionUser, c.env.JWT_SECRET, 'HS256');

    setCookie(c, 'auth_token', token, {
        httpOnly: true,
        sameSite: 'Lax',
        secure: true,
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
    });

    return c.json({
        user: {
            id: user.id,
            name: user.name,
            username: user.username,
            ohrid: user.ohrid || '',
            email: user.email,
            role: user.role,
            base_role: user.base_role,
            role_label: user.role_label,
        },
    });
});

// Get current logged-in user (reads fresh profile + role metadata from DB)
app.get('/api/auth/me', requireAuth, (c) => {
    const u = c.get('user');
    return c.json({
        user: {
            id: u.id,
            name: u.name,
            username: u.username,
            ohrid: u.ohrid || '',
            email: u.email,
            role: u.role,
            base_role: u.base_role,
            role_label: u.role_label,
        },
    });
});

// Logout
app.post('/api/auth/logout', (c) => {
    deleteCookie(c, 'auth_token', { path: '/' });
    return c.json({ ok: true });
});

// ------------------------------------------------------------------
// UPDATES & SEARCH ROUTES
// ------------------------------------------------------------------

// List updates with server-side pagination, search & category filter
// Agents (by base_role) ONLY see updates assigned to them in update_recipients
app.get('/api/updates', requireAuth, async (c) => {
    const user = c.get('user');
    const q = (c.req.query('q') || '').trim();
    const category = (c.req.query('category') || 'all').trim();
    const rawPage = Number(c.req.query('page') || 1);
    const rawLimit = Number(c.req.query('limit') || 20);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 100) : 20;
    const offset = (page - 1) * limit;

    const sql = neon(c.env.DATABASE_URL);

    const hasQuery = q.length > 0;
    const hasCategory = category !== 'all';
    const isAgent = user.base_role === 'agent';

    const countRows = await sql`
      SELECT COUNT(*)::int AS total
      FROM updates u
      WHERE
        (
          ${!isAgent}
          OR EXISTS (
            SELECT 1 FROM update_recipients r
            WHERE r.update_id = u.id AND r.user_id = ${user.id}
          )
        )
        AND (${!hasCategory} OR u.category = ${category})
        AND (
          ${!hasQuery}
          OR u.title ILIKE ${'%' + q + '%'}
          OR u.previous_rule ILIKE ${'%' + q + '%'}
          OR u.new_rule ILIKE ${'%' + q + '%'}
          OR u.comments ILIKE ${'%' + q + '%'}
          OR u.marketplace ILIKE ${'%' + q + '%'}
          OR u.case_id ILIKE ${'%' + q + '%'}
          OR u.tracking_id ILIKE ${'%' + q + '%'}
          OR u.uow_id ILIKE ${'%' + q + '%'}
          OR u.week_label ILIKE ${'%' + q + '%'}
          OR u.example_scenario ILIKE ${'%' + q + '%'}
          OR similarity(u.new_rule, ${q}) > 0.15
        )
    `;

    const total = countRows[0]?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const rows = await sql`
      SELECT id, title, category, week_label, effective_date,
             year, week_number, case_id, marketplace, tracking_id,
             issue_yoda, comments, resolution_yoda, uow_id,
             previous_rule, new_rule, example_scenario, created_by, created_at, updated_at
      FROM updates u
      WHERE
        (
          ${!isAgent}
          OR EXISTS (
            SELECT 1 FROM update_recipients r
            WHERE r.update_id = u.id AND r.user_id = ${user.id}
          )
        )
        AND (${!hasCategory} OR u.category = ${category})
        AND (
          ${!hasQuery}
          OR u.title ILIKE ${'%' + q + '%'}
          OR u.previous_rule ILIKE ${'%' + q + '%'}
          OR u.new_rule ILIKE ${'%' + q + '%'}
          OR u.comments ILIKE ${'%' + q + '%'}
          OR u.marketplace ILIKE ${'%' + q + '%'}
          OR u.case_id ILIKE ${'%' + q + '%'}
          OR u.tracking_id ILIKE ${'%' + q + '%'}
          OR u.uow_id ILIKE ${'%' + q + '%'}
          OR u.week_label ILIKE ${'%' + q + '%'}
          OR u.example_scenario ILIKE ${'%' + q + '%'}
          OR similarity(u.new_rule, ${q}) > 0.15
        )
      ORDER BY
        CASE WHEN ${hasQuery} AND u.title ILIKE ${'%' + q + '%'} THEN 1 ELSE 2 END,
        COALESCE(u.year, EXTRACT(YEAR FROM u.effective_date)::int) DESC,
        COALESCE(u.week_number, EXTRACT(WEEK FROM u.effective_date)::int) DESC,
        u.effective_date DESC,
        u.created_at DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `;

    return c.json({
        updates: rows,
        pagination: {
            page,
            limit,
            total,
            total_pages: totalPages,
            has_more: page < totalPages,
        },
    });
});

// List agent-level users for recipient selection (QA, Manager, Admin — no passwords exposed)
app.get('/api/agents', requireAuth, requirePublisher, async (c) => {
    const sql = neon(c.env.DATABASE_URL);
    const rows = await sql`
      SELECT p.id, p.name, p.username, p.ohrid, p.email, p.team
      FROM profiles p
      JOIN roles r ON r.slug = p.role
      WHERE r.base_role = 'agent'
      ORDER BY p.name ASC
    `;
    return c.json({ agents: rows });
});

// Create a new calibration / SOP update with selective recipients
app.post('/api/updates', requireAuth, requirePublisher, async (c) => {
    const user = c.get('user');

    const body = await c.req.json<{
        title: string;
        category: 'calibration' | 'sop_change' | 'edge_case';
        week_label: string;
        effective_date: string;
        year?: number | null;
        week_number?: number | null;
        case_id?: string;
        marketplace?: string;
        tracking_id?: string;
        issue_yoda?: string;
        comments?: string;
        resolution_yoda?: string;
        uow_id?: string;
        previous_rule: string;
        new_rule: string;
        example_scenario?: string;
        recipient_ids?: string[];
    }>();

    if (!body.title || !body.category || !body.week_label || !body.effective_date || !body.new_rule) {
        return c.json({ error: 'Missing required fields' }, 400);
    }

    const recipientIds = Array.isArray(body.recipient_ids)
        ? Array.from(new Set(body.recipient_ids.filter(Boolean)))
        : [];

    if (recipientIds.length === 0) {
        return c.json({ error: 'Please select at least one user to receive this calibration' }, 400);
    }

    const yearVal = Number.isFinite(Number(body.year)) && Number(body.year) > 0 ? Number(body.year) : null;
    const weekVal = Number.isFinite(Number(body.week_number)) && Number(body.week_number) > 0 ? Number(body.week_number) : null;

    const sql = neon(c.env.DATABASE_URL);
    const rows = await sql`
      INSERT INTO updates (
        title, category, week_label, effective_date,
        year, week_number, case_id, marketplace, tracking_id,
        issue_yoda, comments, resolution_yoda, uow_id,
        previous_rule, new_rule, example_scenario, created_by
      )
      VALUES (
        ${body.title.trim()}, ${body.category}, ${body.week_label.trim()}, ${body.effective_date},
        ${yearVal}, ${weekVal}, ${(body.case_id || '').trim()}, ${(body.marketplace || '').trim().toUpperCase()}, ${(body.tracking_id || '').trim()},
        ${(body.issue_yoda || '').trim()}, ${body.comments || ''}, ${(body.resolution_yoda || '').trim()}, ${(body.uow_id || '').trim()},
        ${body.previous_rule || ''}, ${body.new_rule}, ${body.example_scenario || ''}, ${user.id}
      )
      RETURNING id, title, category, week_label, effective_date,
                year, week_number, case_id, marketplace, tracking_id,
                issue_yoda, comments, resolution_yoda, uow_id,
                previous_rule, new_rule, example_scenario, created_by, created_at, updated_at
    `;

    const created = rows[0];
    await sql`
      INSERT INTO update_recipients (update_id, user_id)
      SELECT ${created.id}, p.id
      FROM profiles p
      JOIN roles r ON r.slug = p.role
      WHERE r.base_role = 'agent' AND p.id = ANY(${recipientIds}::uuid[])
      ON CONFLICT (update_id, user_id) DO NOTHING
    `;

    return c.json({ update: created }, 201);
});

// Edit an existing calibration / SOP update (QA, Manager, & Admin — preserves recipients & acknowledgments)
app.patch('/api/updates/:id', requireAuth, requirePublisher, async (c) => {
    const updateId = c.req.param('id');
    const body = await c.req.json<{
        title: string;
        category: 'calibration' | 'sop_change' | 'edge_case';
        week_label: string;
        effective_date: string;
        year?: number | null;
        week_number?: number | null;
        case_id?: string;
        marketplace?: string;
        tracking_id?: string;
        issue_yoda?: string;
        comments?: string;
        resolution_yoda?: string;
        uow_id?: string;
        previous_rule: string;
        new_rule: string;
        example_scenario?: string;
    }>();

    if (!body.title || !body.category || !body.week_label || !body.effective_date || !body.new_rule) {
        return c.json({ error: 'Missing required fields' }, 400);
    }

    const yearVal = Number.isFinite(Number(body.year)) && Number(body.year) > 0 ? Number(body.year) : null;
    const weekVal = Number.isFinite(Number(body.week_number)) && Number(body.week_number) > 0 ? Number(body.week_number) : null;

    const sql = neon(c.env.DATABASE_URL);
    const rows = await sql`
      UPDATE updates
      SET title = ${body.title.trim()},
          category = ${body.category},
          week_label = ${body.week_label.trim()},
          effective_date = ${body.effective_date},
          year = ${yearVal},
          week_number = ${weekVal},
          case_id = ${(body.case_id || '').trim()},
          marketplace = ${(body.marketplace || '').trim().toUpperCase()},
          tracking_id = ${(body.tracking_id || '').trim()},
          issue_yoda = ${(body.issue_yoda || '').trim()},
          comments = ${body.comments || ''},
          resolution_yoda = ${(body.resolution_yoda || '').trim()},
          uow_id = ${(body.uow_id || '').trim()},
          previous_rule = ${body.previous_rule || ''},
          new_rule = ${body.new_rule},
          example_scenario = ${body.example_scenario || ''},
          updated_at = NOW()
      WHERE id = ${updateId}
      RETURNING id, title, category, week_label, effective_date,
                year, week_number, case_id, marketplace, tracking_id,
                issue_yoda, comments, resolution_yoda, uow_id,
                previous_rule, new_rule, example_scenario, created_by, created_at, updated_at
    `;

    if (rows.length === 0) {
        return c.json({ error: 'Update not found' }, 404);
    }

    return c.json({ update: rows[0] });
});

// Delete a calibration / SOP update (Manager & Admin only)
app.delete('/api/updates/:id', requireAuth, requireManager, async (c) => {
    const updateId = c.req.param('id');
    const sql = neon(c.env.DATABASE_URL);

    await sql`DELETE FROM update_recipients WHERE update_id = ${updateId}`;
    await sql`DELETE FROM acknowledgments WHERE update_id = ${updateId}`;
    const rows = await sql`
      DELETE FROM updates
      WHERE id = ${updateId}
      RETURNING id
    `;

    if (rows.length === 0) {
        return c.json({ error: 'Update not found' }, 404);
    }

    return c.json({ ok: true, id: updateId });
});

// Add one or more agent-level users as recipients of an existing update
app.post('/api/updates/:id/recipients', requireAuth, requirePublisher, async (c) => {
    const updateId = c.req.param('id');
    const body = await c.req.json<{ user_ids: string[] }>();
    const userIds = Array.isArray(body.user_ids)
        ? Array.from(new Set(body.user_ids.filter(Boolean)))
        : [];

    if (userIds.length === 0) {
        return c.json({ error: 'No users selected' }, 400);
    }

    const sql = neon(c.env.DATABASE_URL);
    await sql`
      DELETE FROM acknowledgments a
      WHERE a.update_id = ${updateId}
        AND a.user_id = ANY(${userIds}::uuid[])
        AND NOT EXISTS (
          SELECT 1 FROM update_recipients r
          WHERE r.update_id = ${updateId} AND r.user_id = a.user_id
        )
    `;
    await sql`
      INSERT INTO update_recipients (update_id, user_id)
      SELECT ${updateId}, p.id
      FROM profiles p
      JOIN roles r ON r.slug = p.role
      WHERE r.base_role = 'agent' AND p.id = ANY(${userIds}::uuid[])
      ON CONFLICT (update_id, user_id) DO NOTHING
    `;

    return c.json({ ok: true });
});

// Remove a user from an update's recipients (clears ack so re-adding starts in Pending)
app.delete('/api/updates/:id/recipients/:userId', requireAuth, requirePublisher, async (c) => {
    const updateId = c.req.param('id');
    const targetUserId = c.req.param('userId');
    const sql = neon(c.env.DATABASE_URL);

    await sql`
      DELETE FROM update_recipients
      WHERE update_id = ${updateId} AND user_id = ${targetUserId}
    `;
    await sql`
      DELETE FROM acknowledgments
      WHERE update_id = ${updateId} AND user_id = ${targetUserId}
    `;

    return c.json({ ok: true });
});

// ------------------------------------------------------------------
// ACKNOWLEDGMENT ROUTES (STRICT ROLE PRIVACY)
// ------------------------------------------------------------------

app.get('/api/updates/:id/acknowledgments', requireAuth, async (c) => {
    const updateId = c.req.param('id');
    const user = c.get('user');
    const sql = neon(c.env.DATABASE_URL);

    // Agent view: strictly private to their own record & only if assigned
    if (user.base_role === 'agent') {
        const assigned = await sql`
          SELECT 1 FROM update_recipients
          WHERE update_id = ${updateId} AND user_id = ${user.id}
          LIMIT 1
        `;
        if (assigned.length === 0) {
            return c.json({ error: 'You do not have access to this calibration update' }, 403);
        }

        const mine = await sql`
          SELECT read_at
          FROM acknowledgments
          WHERE update_id = ${updateId} AND user_id = ${user.id}
          LIMIT 1
        `;
        return c.json({
            scope: 'self',
            acknowledged: mine.length > 0,
            read_at: mine[0]?.read_at || null,
        });
    }

    const acknowledged = await sql`
      SELECT p.id, p.name, p.username, p.ohrid, p.email, p.team, a.read_at,
             ack_by.name AS acknowledged_by_name
      FROM update_recipients r
      JOIN profiles p ON p.id = r.user_id
      JOIN roles rl ON rl.slug = p.role
      JOIN acknowledgments a ON a.update_id = r.update_id AND a.user_id = r.user_id
      LEFT JOIN profiles ack_by ON ack_by.id = a.acknowledged_by
      WHERE r.update_id = ${updateId} AND rl.base_role = 'agent'
      ORDER BY a.read_at DESC
    `;

    const pending = await sql`
      SELECT p.id, p.name, p.username, p.ohrid, p.email, p.team
      FROM update_recipients r
      JOIN profiles p ON p.id = r.user_id
      JOIN roles rl ON rl.slug = p.role
      WHERE r.update_id = ${updateId}
        AND rl.base_role = 'agent'
        AND NOT EXISTS (
          SELECT 1 FROM acknowledgments a
          WHERE a.update_id = ${updateId} AND a.user_id = p.id
        )
      ORDER BY p.name ASC
    `;

    const unassigned = await sql`
      SELECT p.id, p.name, p.username, p.ohrid, p.email, p.team
      FROM profiles p
      JOIN roles rl ON rl.slug = p.role
      WHERE rl.base_role = 'agent'
        AND NOT EXISTS (
          SELECT 1 FROM update_recipients r
          WHERE r.update_id = ${updateId} AND r.user_id = p.id
        )
      ORDER BY p.name ASC
    `;

    return c.json({
        scope: 'team',
        acknowledged,
        pending,
        unassigned,
        total_agents: acknowledged.length + pending.length,
    });
});

// Record logged-in user's acknowledgment (agents must be assigned)
app.post('/api/updates/:id/acknowledge', requireAuth, async (c) => {
    const updateId = c.req.param('id');
    const user = c.get('user');
    const sql = neon(c.env.DATABASE_URL);

    if (user.base_role === 'agent') {
        const assigned = await sql`
          SELECT 1 FROM update_recipients
          WHERE update_id = ${updateId} AND user_id = ${user.id}
          LIMIT 1
        `;
        if (assigned.length === 0) {
            return c.json({ error: 'You do not have access to this calibration update' }, 403);
        }
    }

    const rows = await sql`
      INSERT INTO acknowledgments (update_id, user_id)
      VALUES (${updateId}, ${user.id})
      ON CONFLICT (update_id, user_id) DO NOTHING
      RETURNING read_at
    `;

    return c.json({
        acknowledged: true,
        read_at: rows[0]?.read_at || new Date().toISOString(),
    });
});

// Mark an update acknowledged on behalf of an assigned agent (QA, Manager, & Admin)
app.post('/api/updates/:id/acknowledgments/:userId', requireAuth, requirePublisher, async (c) => {
    const updateId = c.req.param('id');
    const targetUserId = c.req.param('userId');
    const currentUser = c.get('user');
    const sql = neon(c.env.DATABASE_URL);

    const assigned = await sql`
      SELECT 1 FROM update_recipients
      WHERE update_id = ${updateId} AND user_id = ${targetUserId}
      LIMIT 1
    `;
    if (assigned.length === 0) {
        return c.json({ error: 'User is not assigned to this calibration update' }, 400);
    }

    const rows = await sql`
      INSERT INTO acknowledgments (update_id, user_id, acknowledged_by)
      VALUES (${updateId}, ${targetUserId}, ${currentUser.id})
      ON CONFLICT (update_id, user_id) DO NOTHING
      RETURNING read_at
    `;

    return c.json({
        acknowledged: true,
        read_at: rows[0]?.read_at || new Date().toISOString(),
        acknowledged_by_name: currentUser.name,
    });
});

// Revert (unacknowledge) a user's acknowledgment on an update (Manager & Admin only)
app.delete('/api/updates/:id/acknowledgments/:userId', requireAuth, requireManager, async (c) => {
    const updateId = c.req.param('id');
    const targetUserId = c.req.param('userId');
    const sql = neon(c.env.DATABASE_URL);

    const rows = await sql`
      DELETE FROM acknowledgments
      WHERE update_id = ${updateId} AND user_id = ${targetUserId}
      RETURNING update_id, user_id
    `;

    return c.json({ ok: true, removed: rows.length > 0 });
});

// ------------------------------------------------------------------
// TEAMS MANAGEMENT ROUTES (ADMIN & MANAGER)
// ------------------------------------------------------------------

app.get('/api/teams', requireAuth, requireManager, async (c) => {
    const sql = neon(c.env.DATABASE_URL);
    const rows = await sql`
      SELECT t.id, t.name, COUNT(p.id)::int AS user_count
      FROM teams t
      LEFT JOIN profiles p ON p.team = t.name
      GROUP BY t.id, t.name
      ORDER BY t.name ASC
    `;
    return c.json({ teams: rows });
});

app.post('/api/teams', requireAuth, requireManager, async (c) => {
    const body = await c.req.json<{ name: string }>();
    const name = (body.name || '').trim();
    if (!name) {
        return c.json({ error: 'Team name cannot be empty' }, 400);
    }

    const sql = neon(c.env.DATABASE_URL);
    const dup = await sql`SELECT id FROM teams WHERE LOWER(name) = LOWER(${name}) LIMIT 1`;
    if (dup.length > 0) {
        return c.json({ error: 'A team with this name already exists' }, 409);
    }

    const rows = await sql`
      INSERT INTO teams (name)
      VALUES (${name})
      RETURNING id, name, 0::int AS user_count
    `;
    return c.json({ team: rows[0] }, 201);
});

app.patch('/api/teams/:id', requireAuth, requireManager, async (c) => {
    const teamId = c.req.param('id');
    const body = await c.req.json<{ name: string }>();
    const newName = (body.name || '').trim();
    if (!newName) {
        return c.json({ error: 'Team name cannot be empty' }, 400);
    }

    const sql = neon(c.env.DATABASE_URL);
    const existing = await sql`SELECT id, name FROM teams WHERE id = ${teamId} LIMIT 1`;
    if (existing.length === 0) {
        return c.json({ error: 'Team not found' }, 404);
    }
    const oldName = existing[0].name;

    const dup = await sql`
      SELECT id FROM teams
      WHERE LOWER(name) = LOWER(${newName}) AND id <> ${teamId}
      LIMIT 1
    `;
    if (dup.length > 0) {
        return c.json({ error: 'Another team already has this name' }, 409);
    }

    await sql`UPDATE teams SET name = ${newName} WHERE id = ${teamId}`;
    if (oldName !== newName) {
        await sql`UPDATE profiles SET team = ${newName} WHERE team = ${oldName}`;
    }

    const countRows = await sql`
      SELECT COUNT(*)::int AS user_count FROM profiles WHERE team = ${newName}
    `;
    return c.json({ team: { id: teamId, name: newName, user_count: countRows[0].user_count } });
});

app.delete('/api/teams/:id', requireAuth, requireManager, async (c) => {
    const teamId = c.req.param('id');
    const sql = neon(c.env.DATABASE_URL);

    const existing = await sql`SELECT id, name FROM teams WHERE id = ${teamId} LIMIT 1`;
    if (existing.length === 0) {
        return c.json({ error: 'Team not found' }, 404);
    }
    const teamName = existing[0].name;

    const inUse = await sql`SELECT COUNT(*)::int AS cnt FROM profiles WHERE team = ${teamName}`;
    if (inUse[0].cnt > 0) {
        return c.json({
            error: `Cannot delete "${teamName}" because ${inUse[0].cnt} user(s) are assigned to it. Reassign them first.`,
        }, 409);
    }

    await sql`DELETE FROM teams WHERE id = ${teamId}`;
    return c.json({ ok: true, id: teamId });
});

// ------------------------------------------------------------------
// ROLES MANAGEMENT ROUTES (ADMIN & MANAGER)
// ------------------------------------------------------------------

app.get('/api/roles', requireAuth, requireManager, async (c) => {
    const currentUser = c.get('user');
    const isAdmin = currentUser.base_role === 'admin';
    const sql = neon(c.env.DATABASE_URL);
    const rows = await sql`
      SELECT r.slug, r.label, r.base_role, r.is_system, COUNT(p.id)::int AS user_count
      FROM roles r
      LEFT JOIN profiles p ON p.role = r.slug
      WHERE (${isAdmin} OR r.base_role <> 'admin')
      GROUP BY r.slug, r.label, r.base_role, r.is_system
      ORDER BY
        CASE r.base_role WHEN 'admin' THEN 0 WHEN 'manager' THEN 1 WHEN 'qa' THEN 2 ELSE 3 END,
        r.label ASC
    `;
    return c.json({ roles: rows });
});

app.post('/api/roles', requireAuth, requireManager, async (c) => {
    const currentUser = c.get('user');
    const body = await c.req.json<{ label: string; base_role: BaseRole }>();
    const label = (body.label || '').trim();
    const baseRole = body.base_role;

    if (!label || !BASE_ROLES.includes(baseRole)) {
        return c.json({ error: 'Role name and valid permission level are required' }, 400);
    }

    if (baseRole === 'admin' && currentUser.base_role !== 'admin') {
        return c.json({ error: 'Only an Admin can create an Admin-level role' }, 403);
    }

    const slug = slugifyRole(label);
    if (!slug) {
        return c.json({ error: 'Role name must include letters or numbers' }, 400);
    }

    const sql = neon(c.env.DATABASE_URL);
    const dup = await sql`
      SELECT slug FROM roles
      WHERE slug = ${slug} OR LOWER(label) = LOWER(${label})
      LIMIT 1
    `;
    if (dup.length > 0) {
        return c.json({ error: 'A role with this name already exists' }, 409);
    }

    const rows = await sql`
      INSERT INTO roles (slug, label, base_role, is_system)
      VALUES (${slug}, ${label}, ${baseRole}, FALSE)
      RETURNING slug, label, base_role, is_system, 0::int AS user_count
    `;
    return c.json({ role: rows[0] }, 201);
});

app.patch('/api/roles/:slug', requireAuth, requireManager, async (c) => {
    const slug = c.req.param('slug');
    const currentUser = c.get('user');
    const body = await c.req.json<{ label: string; base_role?: BaseRole }>();
    const label = (body.label || '').trim();

    if (!label) {
        return c.json({ error: 'Role name cannot be empty' }, 400);
    }

    const sql = neon(c.env.DATABASE_URL);
    const existingRows = await sql`
      SELECT slug, label, base_role, is_system FROM roles WHERE slug = ${slug} LIMIT 1
    `;
    if (existingRows.length === 0) {
        return c.json({ error: 'Role not found' }, 404);
    }
    const existing = existingRows[0];

    if (existing.base_role === 'admin' && currentUser.base_role !== 'admin') {
        return c.json({ error: 'Only an Admin can edit an Admin-level role' }, 403);
    }

    const dup = await sql`
      SELECT slug FROM roles
      WHERE LOWER(label) = LOWER(${label}) AND slug <> ${slug}
      LIMIT 1
    `;
    if (dup.length > 0) {
        return c.json({ error: 'Another role already uses this name' }, 409);
    }

    // Built-in system roles keep their base_role fixed; custom roles may change permission level
    let nextBaseRole: BaseRole = existing.base_role as BaseRole;
    if (!existing.is_system && body.base_role && BASE_ROLES.includes(body.base_role)) {
        if (body.base_role === 'admin' && currentUser.base_role !== 'admin') {
            return c.json({ error: 'Only an Admin can assign Admin-level permissions' }, 403);
        }
        if (currentUser.role === slug && body.base_role !== currentUser.base_role) {
            return c.json({ error: 'You cannot change the permission level of your own role' }, 400);
        }
        nextBaseRole = body.base_role;
    }

    await sql`
      UPDATE roles
      SET label = ${label}, base_role = ${nextBaseRole}
      WHERE slug = ${slug}
    `;

    const countRows = await sql`SELECT COUNT(*)::int AS user_count FROM profiles WHERE role = ${slug}`;
    return c.json({
        role: {
            slug,
            label,
            base_role: nextBaseRole,
            is_system: existing.is_system,
            user_count: countRows[0].user_count,
        },
    });
});

app.delete('/api/roles/:slug', requireAuth, requireManager, async (c) => {
    const slug = c.req.param('slug');
    const currentUser = c.get('user');
    const sql = neon(c.env.DATABASE_URL);

    const existingRows = await sql`
      SELECT slug, label, base_role, is_system FROM roles WHERE slug = ${slug} LIMIT 1
    `;
    if (existingRows.length === 0) {
        return c.json({ error: 'Role not found' }, 404);
    }
    const existing = existingRows[0];

    if (existing.is_system) {
        return c.json({ error: 'Built-in roles cannot be deleted (you can rename their display label instead).' }, 400);
    }
    if (existing.base_role === 'admin' && currentUser.base_role !== 'admin') {
        return c.json({ error: 'Only an Admin can delete an Admin-level role' }, 403);
    }

    const inUse = await sql`SELECT COUNT(*)::int AS cnt FROM profiles WHERE role = ${slug}`;
    if (inUse[0].cnt > 0) {
        return c.json({
            error: `Cannot delete "${existing.label}" because ${inUse[0].cnt} user(s) have this role. Reassign them first.`,
        }, 409);
    }

    await sql`DELETE FROM roles WHERE slug = ${slug}`;
    return c.json({ ok: true, slug });
});

// ------------------------------------------------------------------
// USER MANAGEMENT ROUTES (ADMIN & MANAGER — ADMINS PROTECTED FROM MANAGERS)
// ------------------------------------------------------------------

// List users including passwords (Admins see everyone; Managers cannot see Admin accounts)
app.get('/api/users', requireAuth, requireManager, async (c) => {
    const currentUser = c.get('user');
    const isAdmin = currentUser.base_role === 'admin';
    const sql = neon(c.env.DATABASE_URL);
    const rows = await sql`
      SELECT p.id, p.name, p.username, p.ohrid, p.email, p.role,
             r.base_role, r.label AS role_label,
             p.team, p.password_hash AS password
      FROM profiles p
      JOIN roles r ON r.slug = p.role
      WHERE (${isAdmin} OR r.base_role <> 'admin')
      ORDER BY
        CASE r.base_role WHEN 'admin' THEN 0 WHEN 'manager' THEN 1 WHEN 'qa' THEN 2 ELSE 3 END,
        p.name ASC
    `;

    return c.json({ users: rows });
});

// Create a new user (Only Admins can assign Admin-level roles)
app.post('/api/users', requireAuth, requireManager, async (c) => {
    const currentUser = c.get('user');
    const body = await c.req.json<{
        name: string;
        username: string;
        ohrid: string;
        email: string;
        role: string;
        team?: string;
        password: string;
    }>();

    const name = (body.name || '').trim();
    const username = (body.username || '').trim();
    const ohrid = (body.ohrid || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const roleSlug = (body.role || '').trim();
    const team = (body.team || '').trim() || 'General';
    const password = body.password || '';

    if (!name || !username || !ohrid || !email || !password || !roleSlug) {
        return c.json({ error: 'Name, username, OHRID, email, role, and password are required' }, 400);
    }

    if (!USERNAME_RE.test(username)) {
        return c.json({ error: 'Username must contain only lowercase letters (a-z) with no numbers or spaces' }, 400);
    }

    if (!OHRID_RE.test(ohrid)) {
        return c.json({ error: 'OHRID must be a 9 or 10 digit number' }, 400);
    }

    const sql = neon(c.env.DATABASE_URL);
    const roleRows = await sql`SELECT slug, label, base_role FROM roles WHERE slug = ${roleSlug} LIMIT 1`;
    if (roleRows.length === 0) {
        return c.json({ error: 'Selected role does not exist' }, 400);
    }
    const roleInfo = roleRows[0];

    if (roleInfo.base_role === 'admin' && currentUser.base_role !== 'admin') {
        return c.json({ error: 'Only an Admin can create an Admin-level account' }, 403);
    }

    // Ensure team exists in teams list
    await sql`INSERT INTO teams (name) VALUES (${team}) ON CONFLICT (name) DO NOTHING`;

    const dupEmail = await sql`SELECT id FROM profiles WHERE LOWER(email) = LOWER(${email}) LIMIT 1`;
    if (dupEmail.length > 0) {
        return c.json({ error: 'A user with this email already exists' }, 409);
    }
    const dupUsername = await sql`SELECT id FROM profiles WHERE username = ${username} LIMIT 1`;
    if (dupUsername.length > 0) {
        return c.json({ error: 'A user with this username already exists' }, 409);
    }
    const dupOhrid = await sql`SELECT id FROM profiles WHERE ohrid = ${ohrid} LIMIT 1`;
    if (dupOhrid.length > 0) {
        return c.json({ error: 'A user with this OHRID already exists' }, 409);
    }

    const rows = await sql`
      INSERT INTO profiles (name, username, ohrid, email, role, team, password_hash)
      VALUES (${name}, ${username}, ${ohrid}, ${email}, ${roleSlug}, ${team}, ${password})
      RETURNING id, name, username, ohrid, email, role, team, password_hash AS password
    `;

    return c.json({
        user: {
            ...rows[0],
            base_role: roleInfo.base_role,
            role_label: roleInfo.label,
        },
    }, 201);
});

// Update a user's details (Admins can edit anyone; Managers cannot edit Admins or assign Admin-level roles)
app.patch('/api/users/:id', requireAuth, requireManager, async (c) => {
    const targetUserId = c.req.param('id');
    const currentUser = c.get('user');
    const body = await c.req.json<{
        name: string;
        username: string;
        ohrid: string;
        email: string;
        role: string;
        team?: string;
    }>();

    const name = (body.name || '').trim();
    const username = (body.username || '').trim();
    const ohrid = (body.ohrid || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const roleSlug = (body.role || '').trim();
    const team = (body.team || '').trim() || 'General';

    if (!name || !username || !ohrid || !email || !roleSlug) {
        return c.json({ error: 'Name, username, OHRID, email, and role are required' }, 400);
    }

    if (!USERNAME_RE.test(username)) {
        return c.json({ error: 'Username must contain only lowercase letters (a-z) with no numbers or spaces' }, 400);
    }

    if (!OHRID_RE.test(ohrid)) {
        return c.json({ error: 'OHRID must be a 9 or 10 digit number' }, 400);
    }

    const sql = neon(c.env.DATABASE_URL);
    const targetRows = await sql`
      SELECT p.id, p.role, r.base_role
      FROM profiles p
      JOIN roles r ON r.slug = p.role
      WHERE p.id = ${targetUserId}
      LIMIT 1
    `;
    if (targetRows.length === 0) {
        return c.json({ error: 'User not found' }, 404);
    }

    const roleRows = await sql`SELECT slug, label, base_role FROM roles WHERE slug = ${roleSlug} LIMIT 1`;
    if (roleRows.length === 0) {
        return c.json({ error: 'Selected role does not exist' }, 400);
    }
    const nextRole = roleRows[0];

    if (targetUserId === currentUser.id && nextRole.base_role !== currentUser.base_role) {
        return c.json({ error: 'You cannot change your own role permission level' }, 400);
    }

    if ((targetRows[0].base_role === 'admin' || nextRole.base_role === 'admin') && currentUser.base_role !== 'admin') {
        return c.json({ error: 'Only an Admin can modify Admin accounts or assign an Admin-level role' }, 403);
    }

    // Ensure team exists in teams list
    await sql`INSERT INTO teams (name) VALUES (${team}) ON CONFLICT (name) DO NOTHING`;

    const dupEmail = await sql`
      SELECT id FROM profiles
      WHERE LOWER(email) = LOWER(${email}) AND id <> ${targetUserId}
      LIMIT 1
    `;
    if (dupEmail.length > 0) {
        return c.json({ error: 'Another user already uses this email address' }, 409);
    }
    const dupUsername = await sql`
      SELECT id FROM profiles
      WHERE username = ${username} AND id <> ${targetUserId}
      LIMIT 1
    `;
    if (dupUsername.length > 0) {
        return c.json({ error: 'Another user already uses this username' }, 409);
    }
    const dupOhrid = await sql`
      SELECT id FROM profiles
      WHERE ohrid = ${ohrid} AND id <> ${targetUserId}
      LIMIT 1
    `;
    if (dupOhrid.length > 0) {
        return c.json({ error: 'Another user already uses this OHRID' }, 409);
    }

    const rows = await sql`
      UPDATE profiles
      SET name = ${name}, username = ${username}, ohrid = ${ohrid}, email = ${email}, role = ${roleSlug}, team = ${team}
      WHERE id = ${targetUserId}
      RETURNING id, name, username, ohrid, email, role, team, password_hash AS password
    `;

    return c.json({
        user: {
            ...rows[0],
            base_role: nextRole.base_role,
            role_label: nextRole.label,
        },
    });
});

// Update a user's password (Managers cannot change Admin passwords)
app.patch('/api/users/:id/password', requireAuth, requireManager, async (c) => {
    const targetUserId = c.req.param('id');
    const currentUser = c.get('user');
    const body = await c.req.json<{ password: string }>();
    const password = body.password || '';

    if (!password) {
        return c.json({ error: 'Password cannot be empty' }, 400);
    }

    const sql = neon(c.env.DATABASE_URL);
    const targetRows = await sql`
      SELECT p.id, r.base_role, r.label AS role_label
      FROM profiles p
      JOIN roles r ON r.slug = p.role
      WHERE p.id = ${targetUserId}
      LIMIT 1
    `;
    if (targetRows.length === 0) {
        return c.json({ error: 'User not found' }, 404);
    }
    if (targetRows[0].base_role === 'admin' && currentUser.base_role !== 'admin') {
        return c.json({ error: 'Only an Admin can change an Admin password' }, 403);
    }

    const rows = await sql`
      UPDATE profiles
      SET password_hash = ${password}
      WHERE id = ${targetUserId}
      RETURNING id, name, username, ohrid, email, role, team, password_hash AS password
    `;

    return c.json({
        user: {
            ...rows[0],
            base_role: targetRows[0].base_role,
            role_label: targetRows[0].role_label,
        },
    });
});

// Delete a user (Managers cannot delete Admin accounts; self-delete blocked)
app.delete('/api/users/:id', requireAuth, requireManager, async (c) => {
    const targetUserId = c.req.param('id');
    const currentUser = c.get('user');

    if (targetUserId === currentUser.id) {
        return c.json({ error: 'You cannot delete your own account' }, 400);
    }

    const sql = neon(c.env.DATABASE_URL);
    const targetRows = await sql`
      SELECT p.id, r.base_role
      FROM profiles p
      JOIN roles r ON r.slug = p.role
      WHERE p.id = ${targetUserId}
      LIMIT 1
    `;
    if (targetRows.length === 0) {
        return c.json({ error: 'User not found' }, 404);
    }
    if (targetRows[0].base_role === 'admin' && currentUser.base_role !== 'admin') {
        return c.json({ error: 'Only an Admin can delete an Admin account' }, 403);
    }

    await sql`DELETE FROM update_recipients WHERE user_id = ${targetUserId}`;
    await sql`UPDATE acknowledgments SET acknowledged_by = NULL WHERE acknowledged_by = ${targetUserId}`;
    await sql`DELETE FROM acknowledgments WHERE user_id = ${targetUserId}`;
    await sql`UPDATE updates SET created_by = NULL WHERE created_by = ${targetUserId}`;

    await sql`DELETE FROM profiles WHERE id = ${targetUserId}`;

    return c.json({ ok: true, id: targetUserId });
});

export default app;
