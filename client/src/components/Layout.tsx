import { useId, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Home, ClipboardList, Dumbbell, Scale, TrendingUp, Sun, Moon, Settings } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { authApi } from '@/api/auth';
import type { UnitSystem } from '@/types';
import toast from 'react-hot-toast';

const navItems = [
  { to: '/',            label: 'Dashboard',   icon: Home },
  { to: '/plans',       label: 'Plans',        icon: ClipboardList },
  { to: '/workouts',    label: 'Workouts',    icon: Dumbbell },
  { to: '/weight',      label: 'Weight',      icon: Scale },
  { to: '/progression', label: 'Progression', icon: TrendingUp },
];

export default function Layout() {
  const { user, logout, setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const unitMutation = useMutation({
    mutationFn: (unitSystem: UnitSystem) => authApi.updateMe({ unitSystem }),
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      // Invalidate all queries so displayed values refresh
      qc.invalidateQueries();
      toast.success(`Switched to ${updatedUser.unitSystem === 'IMPERIAL' ? 'Imperial (lb)' : 'Metric (kg)'}`);
    },
    onError: () => toast.error('Failed to save unit preference'),
  });

  const handleLogout = () => { logout(); navigate('/login'); };

  const isImperial = user?.unitSystem === 'IMPERIAL';

  const [settingsOpen, setSettingsOpen] = useState(false);

  const themeAndUnits = (
    <SettingsPanel
      theme={theme}
      toggleTheme={toggleTheme}
      isImperial={isImperial}
      onUnitChange={(system) => unitMutation.mutate(system)}
      unitPending={unitMutation.isPending}
      email={user?.email}
      onEditProfile={() => { setSettingsOpen(false); navigate('/onboarding'); }}
      onSignOut={handleLogout}
    />
  );

  return (
    <div className="min-h-screen flex bg-canvas">
      {/* Mobile top bar — only below lg, where nav lives in the bottom tab
          bar instead. pt-[env(...)] pads for the notch/status bar instead
          of a fixed height, so the bar grows on devices that need it and
          stays 56px (h-14) everywhere else. */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 bg-surface border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="flex items-center justify-between px-4 h-14">
          <span className="font-extrabold text-ink flex items-center gap-1.5">
            <Logo className="w-5 h-5" /> BodLife
          </span>
          <button
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            className="p-2 -m-2 rounded-lg text-ink hover:bg-surface-2 transition-colors"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Sidebar — lg+ only (normal flex-flow column, not an overlay — the
          drawer/transform mechanic mobile used to share with this is gone
          now that mobile nav lives in the bottom tab bar instead) */}
      <aside className="hidden lg:flex w-56 bg-surface border-r border-line flex-col">
        <div className="px-6 py-5 border-b border-line flex items-center gap-2">
          <span className="text-xl font-extrabold text-ink flex items-center gap-2">
            <Logo className="w-6 h-6" /> BodLife
          </span>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-surface-2 text-accent-violet'
                    : 'text-muted hover:bg-surface-2 hover:text-ink'
                }`
              }
            >
              <Icon className="w-[18px] h-[18px]" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-4 border-t border-line">{themeAndUnits}</div>
      </aside>

      {/* Main content — top offset matches the mobile bar's actual height
          (56px + safe-area-inset-top), falls back to 0 padding on lg+ where
          there's no fixed bar. Bottom padding clears the mobile tab bar
          (and its home-indicator inset) below lg; none needed on lg+. */}
      <main className="flex-1 overflow-auto pt-[calc(3.5rem_+_env(safe-area-inset-top))] lg:pt-0 pb-[calc(4rem_+_env(safe-area-inset-bottom))] lg:pb-0">
        <Outlet />
      </main>

      {/* Bottom tab bar — mobile primary navigation. 5 items keeps this
          well within thumb reach one-handed, mid-workout, on a phone. */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-line pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2 min-h-[48px] text-[11px] font-medium transition-colors ${
                  isActive ? 'text-accent-violet' : 'text-muted'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>

      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Settings">
        {themeAndUnits}
      </Modal>
    </div>
  );
}

interface SettingsPanelProps {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  isImperial: boolean;
  onUnitChange: (system: UnitSystem) => void;
  unitPending: boolean;
  email: string | undefined;
  onEditProfile: () => void;
  onSignOut: () => void;
}

// Shared by the desktop sidebar and the mobile Settings modal so the two
// don't drift — same theme/unit toggles and account actions either way.
function SettingsPanel({
  theme, toggleTheme, isImperial, onUnitChange, unitPending, email, onEditProfile, onSignOut,
}: SettingsPanelProps) {
  const themeLabelId = useId();
  const unitsLabelId = useId();
  return (
    <div className="space-y-3">
      <div role="group" aria-labelledby={themeLabelId}>
        <p id={themeLabelId} className="text-xs text-muted mb-1.5">Theme</p>
        <div className="flex rounded-lg border border-line overflow-hidden text-xs font-medium">
          <button
            onClick={() => theme === 'light' || toggleTheme()}
            aria-pressed={theme === 'light'}
            className={`flex-1 py-1.5 flex items-center justify-center gap-1.5 transition-colors ${
              theme === 'light' ? 'bg-btn-primary text-btn-primary-text' : 'text-muted hover:bg-surface-2'
            }`}
          >
            <Sun className="w-3.5 h-3.5" /> Light
          </button>
          <button
            onClick={() => theme === 'dark' || toggleTheme()}
            aria-pressed={theme === 'dark'}
            className={`flex-1 py-1.5 flex items-center justify-center gap-1.5 transition-colors ${
              theme === 'dark' ? 'bg-btn-primary text-btn-primary-text' : 'text-muted hover:bg-surface-2'
            }`}
          >
            <Moon className="w-3.5 h-3.5" /> Dark
          </button>
        </div>
      </div>

      <div role="group" aria-labelledby={unitsLabelId}>
        <p id={unitsLabelId} className="text-xs text-muted mb-1.5">Units</p>
        <div className="flex rounded-lg border border-line overflow-hidden text-xs font-medium">
          <button
            onClick={() => !isImperial || onUnitChange('METRIC')}
            disabled={unitPending}
            aria-pressed={!isImperial}
            className={`flex-1 py-1.5 transition-colors ${
              !isImperial ? 'bg-btn-primary text-btn-primary-text' : 'text-muted hover:bg-surface-2'
            }`}
          >
            kg
          </button>
          <button
            onClick={() => isImperial || onUnitChange('IMPERIAL')}
            disabled={unitPending}
            aria-pressed={isImperial}
            className={`flex-1 py-1.5 transition-colors ${
              isImperial ? 'bg-btn-primary text-btn-primary-text' : 'text-muted hover:bg-surface-2'
            }`}
          >
            lb
          </button>
        </div>
      </div>

      <div>
        <p className="text-xs text-muted truncate">{email}</p>
        <div className="flex items-center gap-3 mt-1">
          <button onClick={onEditProfile} className="text-xs text-accent-violet hover:underline transition-opacity">
            Edit profile
          </button>
          <button onClick={onSignOut} className="text-xs text-danger hover:opacity-80 transition-opacity">
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
