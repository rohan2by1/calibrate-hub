import { useEffect, useState } from 'react';
import { api } from './lib/api';
import type { AckResponse, CalibrationUpdate, User } from './types';
import { LoginView } from './components/LoginView';
import { TopBar } from './components/TopBar';
import { UpdatesSidebar } from './components/UpdatesSidebar';
import { UpdateViewer } from './components/UpdateViewer';
import { CompliancePanel } from './components/CompliancePanel';
import { NewUpdateModal } from './components/NewUpdateModal';
import { TeamModal } from './components/TeamModal';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [updates, setUpdates] = useState<CalibrationUpdate[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [ackData, setAckData] = useState<AckResponse | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUpdate, setEditingUpdate] = useState<CalibrationUpdate | null>(null);
  const [teamModalOpen, setTeamModalOpen] = useState(false);

  useEffect(() => {
    api.me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => {
      api.getUpdates(search, category).then((res) => {
        setUpdates(res.updates);
        setSelectedId((prev) =>
          res.updates.some((u) => u.id === prev) ? prev : res.updates[0]?.id ?? null
        );
      });
    }, 200);
    return () => clearTimeout(t);
  }, [user, search, category]);

  useEffect(() => {
    if (!user || !selectedId) {
      setAckData(null);
      return;
    }
    api.getAcknowledgments(selectedId).then(setAckData);
  }, [user, selectedId]);

  if (checkingAuth) {
    return <div className="h-screen flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>Loading…</div>;
  }

  if (!user) {
    return <LoginView onLogin={setUser} />;
  }

  const selectedUpdate = updates.find((u) => u.id === selectedId) ?? null;

  async function handleAcknowledge() {
    if (!selectedId) return;
    await api.acknowledge(selectedId);
    const updated = await api.getAcknowledgments(selectedId);
    setAckData(updated);
  }

  async function handleAcknowledgeForUser(targetUserId: string) {
    if (!selectedId) return;
    await api.acknowledgeForUser(selectedId, targetUserId);
    const updated = await api.getAcknowledgments(selectedId);
    setAckData(updated);
  }

  async function handleUnacknowledge(targetUserId: string) {
    if (!selectedId) return;
    await api.unacknowledge(selectedId, targetUserId);
    const updated = await api.getAcknowledgments(selectedId);
    setAckData(updated);
  }

  async function handleDeleteUpdate(updateId: string) {
    await api.deleteUpdate(updateId);
    setUpdates((prev) => {
      const next = prev.filter((u) => u.id !== updateId);
      setSelectedId((curr) => (curr === updateId ? next[0]?.id ?? null : curr));
      return next;
    });
  }

  async function handleAddRecipients(userIds: string[]) {
    if (!selectedId) return;
    await api.addRecipients(selectedId, userIds);
    const updated = await api.getAcknowledgments(selectedId);
    setAckData(updated);
  }

  async function handleRemoveRecipient(targetUserId: string) {
    if (!selectedId) return;
    await api.removeRecipient(selectedId, targetUserId);
    const updated = await api.getAcknowledgments(selectedId);
    setAckData(updated);
  }

  async function refreshAcknowledgments() {
    if (!selectedId) return;
    const updated = await api.getAcknowledgments(selectedId);
    setAckData(updated);
  }

  async function handleLogout() {
    await api.logout().catch(() => {});
    setUser(null);
    setUpdates([]);
    setSelectedId(null);
    setTeamModalOpen(false);
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden antialiased">
      <TopBar
        user={user}
        onNewUpdate={() => {
          setEditingUpdate(null);
          setModalOpen(true);
        }}
        onManageTeam={() => setTeamModalOpen(true)}
        onLogout={handleLogout}
      />
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <UpdatesSidebar
          updates={updates}
          selectedId={selectedId}
          search={search}
          category={category}
          onSearchChange={setSearch}
          onCategoryChange={setCategory}
          onSelect={setSelectedId}
        />
        <UpdateViewer
          update={selectedUpdate}
          search={search}
          baseRole={user.base_role}
          ackData={ackData}
          onAcknowledge={handleAcknowledge}
          onEdit={(u) => {
            setEditingUpdate(u);
            setModalOpen(true);
          }}
          onDelete={handleDeleteUpdate}
        />
        <CompliancePanel
          user={user}
          ackData={ackData}
          onAcknowledge={handleAcknowledge}
          onAcknowledgeForUser={handleAcknowledgeForUser}
          onUnacknowledge={handleUnacknowledge}
          onAddRecipients={handleAddRecipients}
          onRemoveRecipient={handleRemoveRecipient}
        />
      </div>
      <NewUpdateModal
        open={modalOpen}
        editingUpdate={editingUpdate}
        onClose={() => {
          setModalOpen(false);
          setEditingUpdate(null);
        }}
        onSaved={(u, isEdit) => {
          if (isEdit) {
            setUpdates((prev) => prev.map((item) => (item.id === u.id ? u : item)));
          } else {
            setUpdates((prev) => [u, ...prev]);
          }
          setSelectedId(u.id);
        }}
      />
      {(user.base_role === 'manager' || user.base_role === 'admin') && (
        <TeamModal
          open={teamModalOpen}
          currentUserId={user.id}
          currentBaseRole={user.base_role}
          onClose={() => setTeamModalOpen(false)}
          onUsersChanged={refreshAcknowledgments}
          onCurrentUserUpdated={setUser}
        />
      )}
    </div>
  );
}
