import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../lib/database.types';

// Core loop: log in → log a reading session → see it on the feed, with the
// shelf updated. The user and book are seeded with the service role so the
// test doesn't depend on onboarding copy or Open Library being reachable.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey || !/localhost|127\.0\.0\.1/.test(url)) {
  throw new Error('E2E tests need a LOCAL Supabase: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
}
const admin = createClient<Database>(url, serviceKey, { auth: { persistSession: false } });

type Seed = { userId: string; email: string; password: string; bookId: string; title: string };

async function seedReader(): Promise<Seed> {
  const suffix = randomUUID().slice(0, 8);
  const email = `e2e-${suffix}@test.local`;
  const password = `pw-${randomUUID()}`;
  const title = `E2E Book ${suffix}`;

  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !created.user) throw error ?? new Error('createUser failed');
  const userId = created.user.id;

  const { error: profileErr } = await admin.from('users').insert({
    id: userId,
    username: `e2e_${suffix}`,
    display_name: 'E2E Reader',
    onboarded_at: new Date().toISOString(),
  });
  if (profileErr) throw profileErr;

  const { data: book, error: bookErr } = await admin
    .from('books')
    .insert({ title, author: 'Test Author', total_pages: 200 })
    .select('id')
    .single();
  if (bookErr || !book) throw bookErr ?? new Error('book insert failed');

  const { error: shelfErr } = await admin
    .from('user_books')
    .insert({ user_id: userId, book_id: book.id, status: 'reading', current_page: 10 });
  if (shelfErr) throw shelfErr;

  return { userId, email, password, bookId: book.id, title };
}

test('a reader logs a session and sees it on their feed', async ({ page }) => {
  const seed = await seedReader();

  await page.goto('/login');
  await page.getByPlaceholder('Email').fill(seed.email);
  await page.getByPlaceholder('Password').fill(seed.password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL(/\/feed/);

  await page.goto(`/log?book=${seed.bookId}`);
  await page.getByRole('button', { name: 'Manual' }).click();
  // The deep link pre-selects the book, so the session form opens directly.
  await expect(page.getByText(seed.title, { exact: true }).first()).toBeVisible();
  await expect(page.getByLabel('START PAGE')).toBeVisible();

  await page.getByLabel('START PAGE').fill('10');
  await page.getByLabel('END PAGE').fill('35');
  await page.getByLabel('MINUTES READ').fill('20');
  await page.getByRole('button', { name: 'Log 25 pages' }).click();

  await expect(page).toHaveURL(/\/feed/);
  await expect(page.getByText(seed.title).first()).toBeVisible();

  // The RPC wrote the session and advanced the shelf in the same transaction.
  const { data: sessions } = await admin
    .from('reading_sessions')
    .select('start_page, end_page, duration_minutes')
    .eq('user_id', seed.userId);
  expect(sessions).toEqual([{ start_page: 10, end_page: 35, duration_minutes: 20 }]);

  const { data: shelf } = await admin
    .from('user_books')
    .select('status, current_page')
    .eq('user_id', seed.userId)
    .eq('book_id', seed.bookId)
    .single();
  expect(shelf).toEqual({ status: 'reading', current_page: 35 });
});

test('signed-out visitors are sent to login', async ({ page }) => {
  await page.goto('/feed');
  await expect(page).toHaveURL(/\/login/);
});
