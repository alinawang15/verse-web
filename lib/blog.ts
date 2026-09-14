// Static blog content for SEO / AEO. Server-rendered from this data so pages
// are fully indexable and can carry Article + FAQ structured data.

export type Block =
  | { type: 'p'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'ul'; items: string[] };

export type FAQ = { q: string; a: string };

export type Post = {
  slug: string;
  title: string;
  description: string;
  date: string; // ISO
  readingTime: string;
  tag: string;
  answer: string; // concise answer surfaced up top (good for AEO)
  body: Block[];
  faq: FAQ[];
};

export const POSTS: Post[] = [
  {
    slug: 'how-to-build-a-reading-habit',
    title: 'How to Build a Daily Reading Habit That Actually Sticks',
    description:
      'A practical, research-backed guide to building a daily reading habit: start small, anchor it to an existing routine, track your streak, and make it social.',
    date: '2026-01-08',
    readingTime: '6 min read',
    tag: 'Habits',
    answer:
      'To build a reading habit that sticks, read at the same time every day, start with a goal so small it feels easy (even 10 pages), attach it to an existing routine, and track your streak so you can see the chain you do not want to break.',
    body: [
      { type: 'p', text: 'Most people do not fail to read because they dislike reading. They fail because reading competes with a phone that is engineered to be effortless. The fix is not willpower. It is design: make reading small, obvious, and rewarding enough that it wins the competition for your attention.' },
      { type: 'h2', text: '1. Start absurdly small' },
      { type: 'p', text: 'A new habit should feel almost too easy to skip. Commit to 10 pages a day, or even five minutes. The point of the first month is not volume, it is showing up. Once the routine is automatic, the page count climbs on its own.' },
      { type: 'h2', text: '2. Anchor it to something you already do' },
      { type: 'p', text: 'Habits form fastest when they piggyback on an existing cue. "After I pour my morning coffee, I read 10 pages." "After I get into bed, I read one chapter." The existing action becomes the reminder, so you never have to rely on motivation.' },
      { type: 'h2', text: '3. Make the streak visible' },
      { type: 'p', text: 'A visible streak turns an abstract intention into a concrete chain you do not want to break. This is the same mechanic that makes fitness apps work. When you can see 12 days in a row, day 13 gets easier, not harder.' },
      { type: 'h2', text: '4. Make it social' },
      { type: 'p', text: 'Accountability is the strongest predictor of whether a habit lasts. Reading has always been solitary, which is exactly why it is so easy to quietly drop. When friends can see your sessions and you can see theirs, a little friendly competition does what willpower cannot.' },
      { type: 'h2', text: '5. Track it so you can see progress' },
      { type: 'p', text: 'What gets measured gets managed. Logging each session, seeing your weekly total climb, and watching your yearly goal fill up creates a feedback loop that keeps you coming back. That is the entire idea behind Verse: it turns pages into progress you can see, share, and compete on.' },
    ],
    faq: [
      { q: 'How long does it take to build a reading habit?', a: 'Research on habit formation suggests it takes anywhere from about three weeks to a few months for a behavior to feel automatic. Reading at the same time each day and tracking a streak both speed this up considerably.' },
      { q: 'How many pages should I read per day to start?', a: 'Start with a target small enough that you will never skip it, such as 10 pages or 15 minutes. Consistency matters far more than volume in the first month.' },
      { q: 'What is the best time of day to read?', a: 'The best time is whatever you can repeat daily. Many readers succeed by anchoring reading to a fixed cue like morning coffee or getting into bed, so the routine becomes automatic.' },
    ],
  },
  {
    slug: 'how-many-books-per-year',
    title: 'How Many Books Can You Realistically Read in a Year?',
    description:
      'Most adults read 12 to 15 books a year. Here is the simple math behind how many books you can read, and how to comfortably read more without forcing it.',
    date: '2026-01-15',
    readingTime: '5 min read',
    tag: 'Goals',
    answer:
      'Reading just 20 pages a day adds up to roughly 20 to 25 books a year. At 30 minutes a day, most readers finish 25 to 40 books annually. The number depends on pace and book length, but small daily consistency beats occasional binges.',
    body: [
      { type: 'p', text: 'The question "how many books should I read in a year" has no universal answer, but the math is surprisingly encouraging. You do not need to read fast or read for hours. You need to read a little, every day.' },
      { type: 'h2', text: 'The simple math' },
      { type: 'p', text: 'The average novel is around 90,000 words, or roughly 300 pages. The average adult reads about 200 to 250 words per minute. That means a typical book takes 6 to 8 hours of reading time.' },
      { type: 'ul', items: [
        '20 pages a day is about 7,300 pages a year, or roughly 20 to 25 average books.',
        '30 minutes a day is about 180 hours a year, or roughly 25 to 30 books.',
        'One hour a day can comfortably reach 50+ books a year.',
      ] },
      { type: 'h2', text: 'Why editions make comparison unfair' },
      { type: 'p', text: 'A page is not a fixed unit. A page of a large-print paperback holds far fewer words than a dense hardcover, and audiobooks have no pages at all. That is why Verse measures in verses, where one verse equals 250 words. It levels every format so your goal and your friends’ goals are actually comparable.' },
      { type: 'h2', text: 'Setting a goal you will actually hit' },
      { type: 'p', text: 'Pick a number that feels like a gentle stretch, not a punishment. A realistic annual goal you exceed is far more motivating than an ambitious one you abandon in February. Track your pace, and let the daily number tell you whether you are on track long before December.' },
    ],
    faq: [
      { q: 'How many books does the average person read per year?', a: 'Surveys consistently put the average adult somewhere around 12 to 15 books per year, though the median is lower because a small number of heavy readers pull the average up.' },
      { q: 'How many books can I read if I read 20 pages a day?', a: 'Twenty pages a day is roughly 7,300 pages a year, which works out to about 20 to 25 average-length books.' },
      { q: 'Do audiobooks count as reading?', a: 'For habit and comprehension purposes, yes. Verse counts audiobook listening toward your totals by converting time into verses, so every format contributes to your goal.' },
    ],
  },
  {
    slug: 'what-is-a-reading-streak',
    title: 'What Is a Reading Streak, and Why Does It Keep You Reading?',
    description:
      'A reading streak is the number of consecutive days you have read. Here is why streaks are one of the most effective tools for building a lasting reading habit.',
    date: '2026-01-22',
    readingTime: '4 min read',
    tag: 'Habits',
    answer:
      'A reading streak is the count of consecutive days you have logged a reading session. Streaks work because they turn an abstract goal into a visible chain you feel motivated to protect, which makes each additional day easier rather than harder.',
    body: [
      { type: 'p', text: 'A reading streak is simple: read at least a little every day, and your streak grows by one. Miss a day, and it resets. That tiny bit of pressure is deceptively powerful.' },
      { type: 'h2', text: 'Why streaks work' },
      { type: 'p', text: 'Streaks tap into a well-documented psychological effect: loss aversion. Once you have a 15-day streak, breaking it feels like losing something you built, so you protect it. The chain becomes its own reward, independent of the reading itself.' },
      { type: 'h2', text: 'The "don’t break the chain" method' },
      { type: 'p', text: 'Popularized as a productivity technique, the idea is to do a small amount of the habit every day and mark it. The unbroken chain of marks becomes something you are reluctant to interrupt. A reading streak is exactly this method, automated.' },
      { type: 'h2', text: 'How to keep a streak alive' },
      { type: 'ul', items: [
        'Set a low daily minimum, so a busy day still counts.',
        'Read at a consistent time so the habit has a home.',
        'Keep a short book or your phone’s reading app handy for days you are pressed for time.',
        'Let friends see your streak, so there is a little social cost to breaking it.',
      ] },
      { type: 'p', text: 'In Verse, your streak is front and center, milestone streaks earn badges, and your friends can see when you are on a roll. That combination of visibility and accountability is what turns a few good days into months of consistent reading.' },
    ],
    faq: [
      { q: 'What counts as reading for a streak?', a: 'In Verse, logging a reading session of at least a few minutes counts toward your streak for that day. The goal is consistency, so even a short session keeps the chain alive.' },
      { q: 'What happens if I miss a day?', a: 'A missed day resets your current streak to zero, but your longest streak is saved as a personal record. Setting a low daily minimum is the best way to avoid accidental resets.' },
      { q: 'Do reading streaks actually work?', a: 'Yes. Streaks leverage loss aversion and the "don’t break the chain" method, both of which are well supported as tools for building consistent daily habits.' },
    ],
  },
  {
    slug: 'how-to-track-your-reading',
    title: 'The Best Way to Track Your Reading in 2026',
    description:
      'From spreadsheets to reading tracker apps, here is how to track your reading effectively, what metrics actually matter, and why tracking helps you read more.',
    date: '2026-02-02',
    readingTime: '6 min read',
    tag: 'Guides',
    answer:
      'The best way to track your reading is to log each session as you finish it, capturing pages and time. Track a weekly total, a streak, and an annual goal. A dedicated reading tracker app beats a spreadsheet because it does the math and adds accountability.',
    body: [
      { type: 'p', text: 'Tracking your reading is one of the highest-leverage things you can do to read more, because it creates a feedback loop. You see progress, progress feels good, and that feeling pulls you back to the book.' },
      { type: 'h2', text: 'What is worth tracking' },
      { type: 'ul', items: [
        'Sessions: pages read and time spent, logged as you go.',
        'A weekly total, so you can see momentum build.',
        'A streak, to reward consistency.',
        'An annual goal, to give the year direction.',
      ] },
      { type: 'h2', text: 'Spreadsheet vs. app' },
      { type: 'p', text: 'A spreadsheet is free and flexible, but you have to build every formula and you will probably stop updating it by March. A reading tracker app removes the friction: it does the math, shows your trends, and, crucially, adds the social accountability a spreadsheet never will.' },
      { type: 'h2', text: 'Why normalized units matter' },
      { type: 'p', text: 'If you track raw pages, you cannot fairly compare a paperback to a Kindle edition to an audiobook. Verse solves this by measuring in verses, where one verse is 250 words. Every format maps onto the same scale, so your stats and your leaderboard are honest.' },
      { type: 'h2', text: 'Make tracking effortless' },
      { type: 'p', text: 'The best tracking system is the one you actually keep up with. Verse is built around a one-tap live timer and a quick manual log, so recording a session takes seconds. From there it handles the totals, the streak, the goal ring, and the feed automatically.' },
    ],
    faq: [
      { q: 'What is the best app to track reading?', a: 'The best reading tracker is one that makes logging effortless and shows progress you care about. Verse focuses on fast session logging, streaks, normalized verse units across formats, and a social leaderboard.' },
      { q: 'Should I track pages or time?', a: 'Both are useful. Pages measure output and time measures effort. Verse captures both and also converts them into verses so different formats are comparable.' },
      { q: 'Does tracking reading help you read more?', a: 'Yes. Tracking creates a visible feedback loop and, when it is social, adds accountability. Both are strongly associated with sticking to a habit.' },
    ],
  },
];

export function getPost(slug: string): Post | undefined {
  return POSTS.find((p) => p.slug === slug);
}

export function formatPostDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}
