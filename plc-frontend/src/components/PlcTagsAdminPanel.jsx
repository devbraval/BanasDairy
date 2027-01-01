import React, { useMemo, useState } from 'react';
import { usePlc } from '../hooks/usePlc';
import { plcService } from '../services/plcService';
import { KNOWN_SECTION_META, canonicalizeTagKey, formatSectionTitle } from '../utils/tagUtils';

const DATA_TYPES = ['REAL', 'INT', 'DINT', 'WORD', 'DWORD', 'BYTE', 'BOOL', 'STRING'];
const CATEGORIES = [
  'temperature',
  'pressure',
  'flow',
  'voltage',
  'current',
  'power',
  'boolean',
  'pid',
  'other',
];

const BUILTIN_SECTIONS = [
  ...Object.keys(KNOWN_SECTION_META),
  'power_meter',
  'other',
];

const EMPTY_FORM = {
  key: '',
  name: '',
  address: '',
  simulationAddress: '',
  dataType: 'REAL',
  unit: '°C',
  category: 'temperature',
  section: 'filtrate_water',
  customSection: '',
  minScale: '',
  maxScale: '',
  decimalPlaces: '2',
  enabled: true,
  simulationEnabled: true,
};

export default function PlcTagsAdminPanel({ onNotify }) {
  const { tagCatalog, tagSource, refreshTags, adminUser, loginAdmin, logoutAdmin } = usePlc();

  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingKey, setEditingKey] = useState(null);
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);

  const [searchQ, setSearchQ] = useState('');
  const [fSection, setFSection] = useState('');
  const [fCategory, setFCategory] = useState('');
  const [fMode, setFMode] = useState('all');

  const notify = (text, bad = false) => {
    if (onNotify) onNotify(text, bad);
  };

  const sectionOptions = useMemo(() => {
    const s = new Set(BUILTIN_SECTIONS);
    (tagCatalog || []).forEach((t) => {
      if (t.section) s.add(t.section);
    });
    return [...s];
  }, [tagCatalog]);

  const categoryOptions = useMemo(() => {
    const c = new Set(CATEGORIES);
    (tagCatalog || []).forEach((t) => {
      if (t.category) c.add(t.category);
    });
    return [...c];
  }, [tagCatalog]);

  const filteredTags = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return (tagCatalog || []).filter((t) => {
      if (fSection && t.section !== fSection) return false;
      if (fCategory && t.category !== fCategory) return false;
      if (fMode === 'simulation' && !t.simulationEnabled) return false;
      if (fMode === 'enabled' && !t.enabled) return false;
      if (fMode === 'disabled' && t.enabled) return false;
      if (!q) return true;
      return [
        t.key,
        t.tagName,
        t.name,
        t.address,
        t.simulationAddress || '',
        t.category,
        t.section,
        t.unit,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [tagCatalog, searchQ, fSection, fCategory, fMode]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      await loginAdmin(username.trim(), password);
      setPassword('');
      notify('Admin session unlocked.');
    } catch (err) {
      notify(err.message || 'Login failed', true);
    } finally {
      setAuthBusy(false);
    }
  };

  const startEdit = (t) => {
    const isKnownSec = sectionOptions.includes(t.section);
    setEditingKey(t.key);
    setForm({
      key: t.key,
      name: t.name,
      address: t.address,
      simulationAddress: t.simulationAddress || '',
      dataType: t.dataType || 'REAL',
      unit: t.unit || '',
      category: t.category || 'temperature',
      section: isKnownSec ? t.section : '__custom',
      customSection: isKnownSec ? '' : t.section,
      minScale: t.minScale !== null && t.minScale !== undefined ? String(t.minScale) : '',
      maxScale: t.maxScale !== null && t.maxScale !== undefined ? String(t.maxScale) : '',
      decimalPlaces: String(t.decimalPlaces ?? 2),
      enabled: Boolean(t.enabled),
      simulationEnabled: Boolean(t.simulationEnabled),
    });
  };

  const resetForm = () => {
    setEditingKey(null);
    setForm(EMPTY_FORM);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!adminUser) {
      notify('Sign in as Admin first.', true);
      return;
    }

    const sectionVal =
      form.section === '__custom' ? form.customSection.trim() : form.section;
    if (!sectionVal) {
      notify('Section name is required.', true);
      return;
    }

    const payload = {
      key: canonicalizeTagKey(form.key),
      name: form.name.trim(),
      address: form.address.trim(),
      simulationAddress: form.simulationAddress.trim() || null,
      dataType: form.dataType,
      unit: form.unit.trim(),
      category: form.category,
      section: sectionVal,
      minScale: form.minScale.trim() === '' ? null : Number(form.minScale),
      maxScale: form.maxScale.trim() === '' ? null : Number(form.maxScale),
      decimalPlaces: Number(form.decimalPlaces || 2),
      enabled: Boolean(form.enabled),
      simulationEnabled: Boolean(form.simulationEnabled),
    };

    setSaving(true);
    try {
      if (editingKey) {
        await plcService.updateTag(editingKey, payload);
        notify(`Updated ${editingKey} and reloaded PLC polling.`);
      } else {
        await plcService.createTag(payload);
        notify(`Added ${payload.key} and started reading live.`);
      }
      await refreshTags();
      resetForm();
    } catch (err) {
      notify(err.message || 'Failed to save tag.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (t, field) => {
    if (!adminUser) {
      notify('Sign in as Admin to enable/disable tags.', true);
      return;
    }
    try {
      await plcService.toggleTag(t.key, { [field]: !t[field] });
      await refreshTags();
      notify(`Updated ${t.key} (${field === 'enabled' ? (!t[field] ? 'Enabled' : 'Disabled') : (!t[field] ? 'Sim ON' : 'Sim OFF')}).`);
    } catch (err) {
      notify(err.message || 'Failed to toggle tag.', true);
    }
  };

  const handleDelete = async (t) => {
    if (!adminUser) {
      notify('Sign in as Admin to delete custom tags.', true);
      return;
    }
    if (!window.confirm(`Delete custom sensor ${t.key} (${t.name})?`)) return;
    try {
      await plcService.deleteTag(t.key);
      await refreshTags();
      notify(`Deleted ${t.key}.`);
    } catch (err) {
      notify(err.message || 'Failed to delete tag.', true);
    }
  };

  const handleReload = async () => {
    if (!adminUser) {
      notify('Sign in as Admin to reload PLC tags.', true);
      return;
    }
    setReloading(true);
    try {
      await plcService.reloadTags();
      await refreshTags();
      notify('PLC tag configuration reloaded live without restart.');
    } catch (err) {
      notify(err.message || 'Reload failed.', true);
    } finally {
      setReloading(false);
    }
  };

  return (
    <div className="g12">
      {/* Admin Auth & Mode Status Card */}
      <div className="card c12">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h3>Dynamic PLC Tag Registry ({(tagCatalog || []).length} tags · Active mode: {tagSource})</h3>
            <div className="sub">
              Add, edit, or toggle Siemens PLC tags dynamically. Changes reload polling immediately without restarting Node.js.
            </div>
          </div>

          {adminUser ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="chipx k-ok">Admin: {adminUser.username}</span>
              <button
                type="button"
                className="btn sm"
                disabled={reloading}
                onClick={handleReload}
              >
                {reloading ? 'Reloading…' : '↻ Reload PLC Tags'}
              </button>
              <button type="button" className="btn sm" onClick={logoutAdmin}>
                Sign out
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <input
                type="text"
                placeholder="Admin username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={{ width: 130, padding: '5px 8px' }}
              />
              <input
                type="password"
                placeholder="Admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ width: 150, padding: '5px 8px' }}
              />
              <button type="submit" className="btn pri sm" disabled={authBusy}>
                {authBusy ? 'Signing in…' : 'Unlock Admin'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Add / Edit Sensor Form (only when Admin unlocked) */}
      {adminUser && (
        <div className="card c12">
          <h3>{editingKey ? `Edit PLC Sensor (${editingKey})` : 'Add New PLC Sensor Tag'}</h3>
          <form className="eform" onSubmit={handleSubmit}>
            <label>
              Tag Key
              <input
                required
                disabled={Boolean(editingKey)}
                placeholder="e.g. TT_09"
                value={form.key}
                onChange={(e) => setForm((f) => ({ ...f, key: e.target.value.toUpperCase() }))}
                style={{ width: 130 }}
              />
            </label>
            <label>
              Sensor Name
              <input
                required
                placeholder="e.g. Blancher Outlet Temp"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                style={{ width: 210 }}
              />
            </label>
            <label>
              Production Address
              <input
                required
                placeholder="DB2,REAL322 or %IW112"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                style={{ width: 165 }}
              />
            </label>
            <label>
              Simulation Address (opt)
              <input
                placeholder="DB2,REAL322"
                value={form.simulationAddress}
                onChange={(e) => setForm((f) => ({ ...f, simulationAddress: e.target.value }))}
                style={{ width: 145 }}
              />
            </label>
            <label>
              Data Type
              <select
                value={form.dataType}
                onChange={(e) => setForm((f) => ({ ...f, dataType: e.target.value }))}
              >
                {DATA_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Unit
              <input
                placeholder="°C, Bar, m³/h"
                value={form.unit}
                onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                style={{ width: 85 }}
              />
            </label>
            <label>
              Category
              <select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Section
              <select
                value={form.section}
                onChange={(e) => setForm((f) => ({ ...f, section: e.target.value }))}
              >
                {sectionOptions.map((s) => (
                  <option key={s} value={s}>
                    {formatSectionTitle(s)} ({s})
                  </option>
                ))}
                <option value="__custom">+ New custom section…</option>
              </select>
            </label>
            {form.section === '__custom' && (
              <label>
                Custom Section
                <input
                  required
                  placeholder="e.g. blancher_zone"
                  value={form.customSection}
                  onChange={(e) => setForm((f) => ({ ...f, customSection: e.target.value }))}
                  style={{ width: 150 }}
                />
              </label>
            )}
            <label>
              Min
              <input
                type="number"
                step="any"
                placeholder="0"
                value={form.minScale}
                onChange={(e) => setForm((f) => ({ ...f, minScale: e.target.value }))}
                style={{ width: 75 }}
              />
            </label>
            <label>
              Max
              <input
                type="number"
                step="any"
                placeholder="150"
                value={form.maxScale}
                onChange={(e) => setForm((f) => ({ ...f, maxScale: e.target.value }))}
                style={{ width: 75 }}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, flexDirection: 'row', paddingTop: 18 }}>
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
              />
              Enabled
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, flexDirection: 'row', paddingTop: 18 }}>
              <input
                type="checkbox"
                checked={form.simulationEnabled}
                onChange={(e) => setForm((f) => ({ ...f, simulationEnabled: e.target.checked }))}
              />
              Simulation
            </label>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
              <button type="submit" className="btn pri" disabled={saving}>
                {saving ? 'Saving…' : editingKey ? 'Save Changes' : '＋ Add Tag'}
              </button>
              {editingKey && (
                <button type="button" className="btn" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Searchable Dynamic Tags Table */}
      <div className="card c12">
        <div className="rbar" style={{ marginBottom: 10 }}>
          <input
            type="search"
            placeholder="Search key, name, or PLC address"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            style={{ minWidth: 220 }}
          />
          <select value={fSection} onChange={(e) => setFSection(e.target.value)}>
            <option value="">All sections</option>
            {sectionOptions.map((s) => (
              <option key={s} value={s}>
                {formatSectionTitle(s)}
              </option>
            ))}
          </select>
          <select value={fCategory} onChange={(e) => setFCategory(e.target.value)}>
            <option value="">All categories</option>
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select value={fMode} onChange={(e) => setFMode(e.target.value)}>
            <option value="all">All statuses ({(tagCatalog || []).length})</option>
            <option value="simulation">Simulation enabled</option>
            <option value="enabled">Enabled only</option>
            <option value="disabled">Disabled only</option>
          </select>
        </div>

        <div className="tw scroll" style={{ maxHeight: 460 }}>
          <table className="t">
            <thead>
              <tr>
                <th>Key</th>
                <th>Name</th>
                <th>Prod Address</th>
                <th>Sim Address</th>
                <th>Type</th>
                <th>Category</th>
                <th>Section</th>
                <th>Unit</th>
                <th className="r">Min / Max</th>
                <th>Enabled</th>
                <th>Sim</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filteredTags.map((t) => (
                <tr key={t.key}>
                  <td>
                    <b>{t.key}</b>
                  </td>
                  <td>{t.name}</td>
                  <td className="num">{t.address}</td>
                  <td className="num">{t.simulationAddress || '—'}</td>
                  <td>{t.dataType}</td>
                  <td>{t.category}</td>
                  <td>{formatSectionTitle(t.section)}</td>
                  <td>{t.unit || '—'}</td>
                  <td className="r num">
                    {t.minScale != null || t.maxScale != null
                      ? `${t.minScale ?? '—'} .. ${t.maxScale ?? '—'}`
                      : '—'}
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`btn sm ${t.enabled ? 'pri' : ''}`}
                      disabled={!adminUser}
                      onClick={() => handleToggle(t, 'enabled')}
                    >
                      {t.enabled ? 'ON' : 'OFF'}
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`btn sm ${t.simulationEnabled ? 'pri' : ''}`}
                      disabled={!adminUser}
                      onClick={() => handleToggle(t, 'simulationEnabled')}
                    >
                      {t.simulationEnabled ? 'SIM' : '—'}
                    </button>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {adminUser ? (
                      <>
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => startEdit(t)}
                        >
                          Edit
                        </button>{' '}
                        {!t.isBuiltin && (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => handleDelete(t)}
                          >
                            Delete
                          </button>
                        )}
                      </>
                    ) : (
                      <span style={{ color: '#94a3b8', fontSize: 11 }}>Read-only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
