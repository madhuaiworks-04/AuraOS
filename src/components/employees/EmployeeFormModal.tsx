'use client';

import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, Copy, ShieldAlert } from 'lucide-react';
import {
  EmployeeAvailability,
  EmployeeProfile,
  EmploymentStatus,
  EmploymentType,
  UserRole,
} from '@/types/aura';
import { useUser } from '@/lib/auth/UserContext';
import {
  AGENCY_DEPARTMENTS,
  AGENCY_EMPLOYMENT_TYPES,
  ALL_STANDARD_DESIGNATIONS,
  DESIGNATION_GROUPS,
} from '@/lib/data/org-structure';

interface EmployeeFormModalProps {
  open: boolean;
  initialEmployee?: EmployeeProfile | null;
  managers: EmployeeProfile[];
  onClose: () => void;
  onSaved: () => void;
}

export function EmployeeFormModal({
  open,
  initialEmployee,
  managers,
  onClose,
  onSaved,
}: EmployeeFormModalProps) {
  const { user } = useUser();
  const isSuperAdminActor = user.role === 'super_admin';
  const isEdit = Boolean(initialEmployee);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [designation, setDesignation] = useState('');
  const [useCustomDesignation, setUseCustomDesignation] = useState(false);
  const [department, setDepartment] = useState('Operations');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('Full-Time');
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().slice(0, 10));
  const [managerId, setManagerId] = useState('');
  const [role, setRole] = useState<UserRole>('employee');
  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus>('Active');
  const [availability, setAvailability] = useState<EmployeeAvailability>('Available');
  const [skillsText, setSkillsText] = useState('');
  const [responsibilitiesText, setResponsibilitiesText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmRoleChange, setConfirmRoleChange] = useState(false);
  const [error, setError] = useState('');
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);

  useEffect(() => {
    if (initialEmployee) {
      setFullName(initialEmployee.fullName);
      setEmail(initialEmployee.email);
      setPhone(initialEmployee.phone || '');
      setAddress(initialEmployee.address || '');
      setEmergencyContactName(initialEmployee.emergencyContactName || '');
      setEmergencyContactPhone(initialEmployee.emergencyContactPhone || '');
      setDesignation(initialEmployee.designation);
      setUseCustomDesignation(
        Boolean(initialEmployee.designation) &&
          !ALL_STANDARD_DESIGNATIONS.includes(initialEmployee.designation)
      );
      setDepartment(initialEmployee.department);
      setEmploymentType(initialEmployee.employmentType);
      setJoiningDate(initialEmployee.joiningDate);
      setManagerId(initialEmployee.managerId || '');
      setRole(initialEmployee.role);
      setEmploymentStatus(initialEmployee.employmentStatus);
      setAvailability(initialEmployee.availability);
      setSkillsText(initialEmployee.skills.join(', '));
      setResponsibilitiesText(initialEmployee.responsibilities.join(', '));
    } else {
      setFullName('');
      setEmail('');
      setPhone('');
      setAddress('');
      setEmergencyContactName('');
      setEmergencyContactPhone('');
      setDesignation('');
      setUseCustomDesignation(false);
      setDepartment('Operations');
      setEmploymentType('Full-Time');
      setJoiningDate(new Date().toISOString().slice(0, 10));
      setManagerId('');
      setRole('employee');
      setEmploymentStatus('Active');
      setAvailability('Available');
      setSkillsText('');
      setResponsibilitiesText('');
    }
    setError('');
    setConfirmRoleChange(false);
    setInviteUrl(null);
  }, [initialEmployee, open]);

  if (!open) return null;

  const roleChanged = isEdit ? initialEmployee?.role !== role : true;
  const involvesAdminRole =
    role === 'super_admin' ||
    role === 'admin' ||
    (isEdit &&
      (initialEmployee?.role === 'super_admin' || initialEmployee?.role === 'admin'));
  const isSensitiveRoleAction = roleChanged && involvesAdminRole;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSensitiveRoleAction && !confirmRoleChange) {
      setError('Please confirm this sensitive administrator role change before saving.');
      return;
    }
    setSubmitting(true);
    setError('');

    const payload = {
      fullName,
      email,
      phone,
      address,
      emergencyContactName,
      emergencyContactPhone,
      designation,
      department,
      employmentType,
      joiningDate,
      managerId: managerId || null,
      role,
      employmentStatus,
      availability,
      skills: skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      responsibilities: responsibilitiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    try {
      const res = await fetch(
        isEdit ? `/api/employees/${initialEmployee!.id}` : '/api/employees',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json()) as { error?: string; inviteUrl?: string | null };
      if (!res.ok) {
        setError(data.error || 'Unable to save employee.');
        setSubmitting(false);
        return;
      }
      onSaved();
      if (!isEdit && data.inviteUrl) {
        setInviteUrl(data.inviteUrl);
      } else {
        onClose();
      }
    } catch {
      setError('Network error while saving employee.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 py-6 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Edit Employee' : 'Add Employee'}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-brand text-2xl text-[var(--text-primary)]">
              {isEdit ? 'Edit Employee Profile' : 'Add Employee & Send Invitation'}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {isEdit
                ? 'Update personal, professional, and role permissions.'
                : 'Creates an employee record and generates a secure activation invitation.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {inviteUrl ? (
          <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <CheckCircle2 className="h-5 w-5" style={{ color: 'var(--status-success)' }} />
              Employee Created &amp; Invitation Generated
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Share this activation link with the employee to set their password and activate
              their AuraOS account:
            </p>
            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs font-mono text-[var(--text-primary)]">
              <span className="truncate">{inviteUrl}</span>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(window.location.origin + inviteUrl)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-sans font-medium text-[var(--accent-highlight)] hover:bg-[var(--bg-hover)]"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-xs font-medium text-white"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div
                className="rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'var(--status-overdue-border)',
                  backgroundColor: 'var(--status-overdue-bg)',
                  color: 'var(--status-overdue)',
                }}
              >
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Full Name *
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Email Address *
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Designation *
                </label>
                <select
                  required={!useCustomDesignation}
                  value={useCustomDesignation ? '__custom__' : designation}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') {
                      setUseCustomDesignation(true);
                      if (ALL_STANDARD_DESIGNATIONS.includes(designation)) {
                        setDesignation('');
                      }
                    } else {
                      setUseCustomDesignation(false);
                      setDesignation(val);
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="">Select Designation...</option>
                  {DESIGNATION_GROUPS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  <option value="__custom__">Custom Designation</option>
                </select>
                {useCustomDesignation && (
                  <input
                    required
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Enter custom designation"
                    className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Department *
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  {AGENCY_DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                  {department && !AGENCY_DEPARTMENTS.includes(department) && (
                    <option value={department}>{department}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Phone Number
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Joining Date
                </label>
                <input
                  type="date"
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Employment Type
                </label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  {AGENCY_EMPLOYMENT_TYPES.map((et) => (
                    <option key={et} value={et}>
                      {et}
                    </option>
                  ))}
                  {employmentType === 'Freelancer' && (
                    <option value="Freelancer">Freelancer</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Access Role (RBAC)
                </label>
                <select
                  value={role}
                  disabled={isEdit && initialEmployee?.role === 'super_admin' && !isSuperAdminActor}
                  onChange={(e) => {
                    setRole(e.target.value as UserRole);
                    setConfirmRoleChange(false);
                  }}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-60"
                >
                  {(isSuperAdminActor || initialEmployee?.role === 'super_admin') && (
                    <option value="super_admin">Super Admin</option>
                  )}
                  <option value="admin">Admin</option>
                  <option value="manager">Manager</option>
                  <option value="team_lead">Team Lead</option>
                  <option value="employee">Employee</option>
                  {role === 'freelancer' && <option value="freelancer">Freelancer</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Reporting Manager
                </label>
                <select
                  value={managerId}
                  onChange={(e) => setManagerId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="">None (Top Level)</option>
                  {managers
                    .filter((m) => m.id !== initialEmployee?.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} ({m.designation})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Employment Status
                </label>
                <select
                  value={employmentStatus}
                  onChange={(e) => setEmploymentStatus(e.target.value as EmploymentStatus)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="Active">Active</option>
                  <option value="On Leave">On Leave</option>
                  <option value="Probation">Probation</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Address (Confidential)
                </label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Emergency Contact Name &amp; Phone
                </label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input
                    placeholder="Name"
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                  <input
                    placeholder="Phone"
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Skills (comma-separated)
                </label>
                <input
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="TypeScript, Operations, Strategy"
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Responsibilities (comma-separated)
                </label>
                <input
                  value={responsibilitiesText}
                  onChange={(e) => setResponsibilitiesText(e.target.value)}
                  placeholder="Team oversight, Client delivery"
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            {isSensitiveRoleAction && (
              <label className="flex items-start gap-2.5 rounded-xl border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] p-3 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={confirmRoleChange}
                  onChange={(e) => setConfirmRoleChange(e.target.checked)}
                  className="mt-0.5 rounded border-[var(--border-subtle)]"
                />
                <span className="flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--status-pending)]" />
                  <span>
                    I confirm this sensitive administrative role assignment ({role.replace('_', ' ')}). This action will be recorded in the administrative audit log.
                  </span>
                </span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create & Invite'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
