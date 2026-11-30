import React, { useState } from 'react';
import { Phone, MessageSquare, Trash2, UserPlus, Users } from 'lucide-react';
import type { Contact } from '../types';
import { formatSmsHref, formatTelHref } from '../utils/storage';

interface ContactsPanelProps {
  contacts: Contact[];
  onAddContact: (contact: Omit<Contact, 'id'>) => void;
  onRemoveContact: (id: string) => void;
  onNotify: (message: string) => void;
}

export const ContactsPanel: React.FC<ContactsPanelProps> = ({
  contacts,
  onAddContact,
  onRemoveContact,
  onNotify,
}) => {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [phone, setPhone] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedName || !trimmedPhone) {
      onNotify('Enter both a contact name and phone number.');
      return;
    }
    onAddContact({
      name: trimmedName,
      role: role.trim() || 'Family',
      phone: trimmedPhone,
    });
    setName('');
    setRole('');
    setPhone('');
    onNotify(`${trimmedName} added to family contacts.`);
  };

  return (
    <section
      id="contacts"
      className="rounded-2xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-white dark:bg-[#15211D] p-6 shadow-sm"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#E6EFEA] dark:border-[#243731] pb-4">
        <div>
          <p className="text-sm font-semibold text-[#125B4F] dark:text-emerald-400">
            Stay connected · One-tap calling
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#142621] dark:text-slate-100">
            Family Contacts
          </h2>
        </div>
        <span className="font-mono text-xs text-[#556B64] dark:text-slate-400 tabular-nums">
          {contacts.length} saved
        </span>
      </div>

      {contacts.length === 0 ? (
        <div className="my-6 rounded-xl border border-dashed border-[#C7D9D0] dark:border-[#2F473F] p-6 text-center">
          <Users className="mx-auto h-8 w-8 text-[#556B64] dark:text-slate-400" />
          <p className="mt-2 text-base font-medium text-[#142621] dark:text-slate-200">
            No contacts saved yet
          </p>
          <p className="mt-1 text-sm text-[#556B64] dark:text-slate-400">
            Add a trusted family member or caregiver below for one-tap calling.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#E6EFEA] dark:divide-[#243731]">
          {contacts.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 py-4"
            >
              <div className="min-w-[160px] flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-semibold text-[#142621] dark:text-slate-100">
                    {c.name}
                  </span>
                  <span className="text-sm text-[#556B64] dark:text-slate-400">
                    · {c.role}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-sm text-[#556B64] dark:text-slate-400 tabular-nums">
                  {c.phone}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={formatTelHref(c.phone)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#125B4F]"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  <span>Call</span>
                </a>
                <a
                  href={formatSmsHref(c.phone)}
                  aria-label={`Text ${c.name}`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-[#EDF4F0] hover:bg-[#E1EDE6] dark:bg-[#1E2E29] dark:hover:bg-[#263B34] px-4 py-2.5 text-sm font-semibold text-[#125B4F] dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  <span>Text</span>
                </a>
                <button
                  type="button"
                  onClick={() => onRemoveContact(c.id)}
                  aria-label={`Remove ${c.name}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 transition-colors"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleSubmit} className="mt-5 border-t border-[#E6EFEA] dark:border-[#243731] pt-5">
        <h3 className="text-base font-semibold text-[#142621] dark:text-slate-100">
          Add a new contact
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="contact-name" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
              Full name
            </label>
            <input
              id="contact-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Maria Santos"
              className="mt-1 w-full min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-3.5 py-2 text-base text-[#142621] dark:text-slate-100 focus-visible:outline-2 focus-visible:outline-[#125B4F]"
            />
          </div>
          <div>
            <label htmlFor="contact-role" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
              Relationship
            </label>
            <input
              id="contact-role"
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Daughter"
              className="mt-1 w-full min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-3.5 py-2 text-base text-[#142621] dark:text-slate-100 focus-visible:outline-2 focus-visible:outline-[#125B4F]"
            />
          </div>
        </div>
        <div className="mt-3">
          <label htmlFor="contact-phone" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
            Phone number with country code
          </label>
          <input
            id="contact-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+639171234567"
            className="mt-1 w-full min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-3.5 py-2 font-mono text-base text-[#142621] dark:text-slate-100 focus-visible:outline-2 focus-visible:outline-[#125B4F]"
          />
        </div>
        <button
          type="submit"
          className="mt-4 inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-5 py-2.5 text-base font-semibold text-white transition-colors whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>Add contact</span>
        </button>
      </form>
    </section>
  );
};
