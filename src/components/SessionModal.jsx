import { useState } from 'react';
import { addDays, formatDate, isoDate, mondayOf, weekLabel } from '../utils';
import Icon from './Icon';
import Modal from './Modal';

export default function SessionModal({ session, onClose, onSubmit, busy }) {
  const editing = Boolean(session);
  const thisMonday = mondayOf(new Date());
  const lastMonday = addDays(thisMonday, -7);
  const nextMonday = addDays(thisMonday, 7);
  const weekChoices = [
    { label: 'Last week', monday: lastMonday },
    { label: 'This week', monday: thisMonday },
    { label: 'Next week', monday: nextMonday },
  ];

  const [form, setForm] = useState(() =>
    session
      ? {
          name: session.name || '',
          week_start: session.week_start,
          week_end: session.week_end,
          note: session.note || '',
        }
      : {
          name: weekLabel(thisMonday),
          week_start: isoDate(thisMonday),
          week_end: isoDate(addDays(thisMonday, 6)),
          note: '',
        },
  );

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const chooseWeek = (start) => {
    setForm((current) => ({
      ...current,
      name: current.name.startsWith('Week of') ? weekLabel(start) : current.name,
      week_start: isoDate(start),
      week_end: isoDate(addDays(start, 6)),
    }));
  };

  const isAutoRange = (monday) =>
    form.week_start === isoDate(monday) && form.week_end === isoDate(addDays(monday, 6));

  const changeStart = (event) => {
    const value = event.target.value;
    const start = new Date(`${value}T00:00:00`);
    setForm((current) => {
      const previous = new Date(`${current.week_start}T00:00:00`);
      const autoEnd =
        !Number.isNaN(previous.getTime()) && current.week_end === isoDate(addDays(previous, 6));
      const valid = !Number.isNaN(start.getTime());
      return {
        ...current,
        name: valid && current.name.startsWith('Week of') ? weekLabel(start) : current.name,
        week_start: value,
        week_end: autoEnd && valid ? isoDate(addDays(start, 6)) : current.week_end,
      };
    });
  };

  return (
    <Modal
      title={editing ? 'Rename week' : 'New week'}
      subtitle={editing ? 'Give this week a name you will recognise' : 'A fresh little page for your expenses'}
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(form);
        }}
      >
        {!editing && (
          <div className="quick-range">
            {weekChoices.map(({ label, monday }) => (
              <button
                key={label}
                type="button"
                onClick={() => chooseWeek(monday)}
                className={`chip-button ${isAutoRange(monday) ? 'active' : ''}`}
              >
                <Icon name="calendar" size={15} /> {label}
              </button>
            ))}
          </div>
        )}

        <div className="form-grid">
          <label className="field field-full">
            <span>Week name <em>*</em></span>
            <input autoFocus required maxLength={120} placeholder="e.g. Week of Nov 24" value={form.name} onChange={update('name')} />
          </label>
          {!editing ? (
            <>
              <label className="field">
                <span>Start date <em>*</em></span>
                <input
                  type="date"
                  required
                  value={form.week_start}
                  onChange={changeStart}
                />
              </label>
              <label className="field">
                <span>End date <em>*</em></span>
                <input type="date" required min={form.week_start} value={form.week_end} onChange={update('week_end')} />
              </label>
            </>
          ) : (
            <div className="field field-full rename-dates">
              <Icon name="calendar" size={14} />
              <span>
                {formatDate(form.week_start)} –{' '}
                {formatDate(form.week_end, { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>
            </div>
          )}
          <label className="field field-full">
            <span>Note <small>(optional)</small></span>
            <input maxLength={255} placeholder="Anything about this week" value={form.note} onChange={update('note')} />
          </label>
        </div>

        <p className="form-hint">
          Dates are filled in from your device calendar — edit them if you need another range.
          Each week keeps its own purchases and total. ✨
        </p>

        <div className="modal-actions">
          <button type="button" className="button button-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Create week'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
