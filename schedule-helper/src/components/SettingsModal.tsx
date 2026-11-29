import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ScheduleSettings } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: ScheduleSettings;
  onClose: () => void;
  onSave: (hoursPerPoint: number, hoursPerDay: number) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, settings, onClose, onSave }) => {
  const [hoursPerPoint, setHoursPerPoint] = useState(settings.hoursPerPoint);
  const [hoursPerDay, setHoursPerDay] = useState(settings.hoursPerDay);

  useEffect(() => {
    if (open) {
      setHoursPerPoint(settings.hoursPerPoint);
      setHoursPerDay(settings.hoursPerDay);
    }
  }, [open, settings.hoursPerPoint, settings.hoursPerDay]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(Math.max(0.5, Number(hoursPerPoint) || 8), Math.max(1, Number(hoursPerDay) || 8));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900">Estimation &amp; JSON Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Hours per Story Point</label>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={hoursPerPoint}
                onChange={(e) => setHoursPerPoint(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">Default is 8 hours per story point (saved in exported JSON).</p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Working Hours per Day</label>
              <input
                type="number"
                min={1}
                step={0.5}
                value={hoursPerDay}
                onChange={(e) => setHoursPerDay(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">Used when converting Story Points into working days.</p>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
