"use client";

import React, { useState } from "react";
import { Plus, User } from "lucide-react";
import type { ProfilesState } from "@/types/pyq";

interface ProfileSwitcherProps {
  profilesState: ProfilesState;
  onProfileChange: (nextState: ProfilesState) => void;
}

export function ProfileSwitcher({ profilesState, onProfileChange }: ProfileSwitcherProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSwitch = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "switch", id }),
      });
      if (res.ok) {
        const next = (await res.json()) as ProfilesState;
        onProfileChange(next);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", name: name.trim() }),
      });
      if (res.ok) {
        const next = (await res.json()) as ProfilesState;
        setName("");
        setCreating(false);
        onProfileChange(next);
      }
    } finally {
      setBusy(false);
    }
  };

  if (creating) {
    return (
      <form onSubmit={handleCreate} className="flex items-center gap-1.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Profile name..."
          autoFocus
          className="w-32 border border-black bg-white px-2 py-1 text-xs text-black focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="cursor-pointer bg-black px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40"
        >
          Create
        </button>
        <button
          type="button"
          onClick={() => {
            setCreating(false);
            setName("");
          }}
          className="cursor-pointer border border-neutral-300 px-2 py-1 text-xs text-neutral-600 hover:border-black hover:text-black"
        >
          Cancel
        </button>
      </form>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center border border-neutral-300 bg-white px-2 py-1">
        <User className="mr-1.5 h-3.5 w-3.5 text-neutral-500" />
        <select
          value={profilesState.activeProfileId}
          disabled={busy}
          onChange={(e) => void handleSwitch(e.target.value)}
          className="cursor-pointer bg-white text-xs font-semibold text-black focus:outline-none"
        >
          {profilesState.profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        onClick={() => setCreating(true)}
        title="Create Profile"
        className="flex cursor-pointer items-center gap-1 border border-neutral-300 bg-white px-2 py-1 text-xs font-semibold text-black hover:border-black"
      >
        <Plus className="h-3.5 w-3.5" />
        Profile
      </button>
    </div>
  );
}
