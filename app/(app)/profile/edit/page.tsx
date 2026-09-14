'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { Avatar } from '@/components/Avatar';

export default function ProfileEditPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { user, profile, updateProfile } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.display_name ?? '');
    setBio(profile.bio ?? '');
    setAvatarUrl(profile.avatar_url ?? '');
  }, [profile]);

  const save = async () => {
    setSaving(true);
    setError(null);
    const res = await updateProfile({
      display_name: displayName.trim() || null,
      bio: bio.trim() || null,
      avatar_url: avatarUrl.trim() || null,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ['lifetime', user?.id] });
    router.push('/profile');
  };

  const name = displayName || profile?.username || 'Reader';

  return (
    <div className="mx-auto max-w-md">
      <Link href="/profile" className="text-sm font-bold text-muted hover:text-ink">
        ← Back
      </Link>
      <h1 className="mt-4 text-2xl font-black tracking-tight text-ink">Edit profile</h1>

      <div className="mt-6 flex items-center gap-4">
        <Avatar uri={avatarUrl || null} name={name} size={64} />
        <div className="flex-1">
          <TextField label="AVATAR IMAGE URL" placeholder="https://…" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} />
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <TextField label="DISPLAY NAME" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your name" />
        <div>
          <p className="micro-label mb-2 text-faint">BIO</p>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            maxLength={160}
            placeholder="A line about what you read…"
            className="w-full resize-none rounded-lg border border-line bg-surface px-3.5 py-3 text-[15px] text-ink placeholder:text-faint outline-none focus:border-accent-ink focus:ring-2 focus:ring-accent-soft"
          />
          <p className="mt-1 text-right text-xs text-faint">{bio.length}/160</p>
        </div>
        {profile?.username ? (
          <p className="text-sm text-muted">
            Username <span className="font-bold text-ink">@{profile.username}</span> can&rsquo;t be changed here.
          </p>
        ) : null}
      </div>

      {error ? <p className="mt-3 text-sm font-medium text-down">{error}</p> : null}

      <Button fullWidth loading={saving} onClick={save} className="mt-6">
        Save changes
      </Button>
    </div>
  );
}
