// Static blog content for SEO / AEO. Server-rendered from this data so pages
// are fully indexable and can carry Article + FAQ structured data.

export type Block =
  | { type: 'p'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] };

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
  {
    slug: 'verse-vs-goodreads',
    title: 'Verse vs. Goodreads: Which Reading Tracker Is Right for You?',
    description:
      'A fair comparison of Verse and Goodreads. Goodreads has the biggest catalog and review community; Verse focuses on session tracking, streaks, and racing friends on a weekly leaderboard.',
    date: '2026-02-10',
    readingTime: '6 min read',
    tag: 'Compare',
    answer:
      'Choose Goodreads if you mainly want a huge book catalog, written reviews, and a large community. Choose Verse if you want to track reading sessions and time, keep a daily streak, measure progress in normalized units across formats, and compete with friends on a weekly leaderboard.',
    body: [
      { type: 'p', text: 'Goodreads and Verse both help you track reading, but they were built for different jobs. Goodreads is a catalog and review network. Verse is a habit and competition tracker, closer in spirit to Strava than to a book database.' },
      { type: 'h2', text: 'What Goodreads is great at' },
      { type: 'ul', items: [
        'The largest book catalog and rating database, owned by Amazon.',
        'Written reviews and a big, established community.',
        'Shelves for organizing what you have read, are reading, and want to read.',
        'An annual Reading Challenge based on number of books finished.',
      ] },
      { type: 'p', text: 'Where Goodreads is thinner is in the day-to-day habit loop. It does not track how long you read, it has limited stats, and its social features are built around reviews rather than friendly competition.' },
      { type: 'h2', text: 'What Verse is built for' },
      { type: 'ul', items: [
        'A live reading timer and quick manual logging for individual sessions.',
        'Daily streaks and milestone badges that reward consistency.',
        'Verses, a normalized unit where one verse equals 250 words, so paperback, Kindle, and audiobook progress are directly comparable.',
        'A weekly leaderboard, a friend feed, and props on each other’s sessions.',
      ] },
      { type: 'h2', text: 'Side by side' },
      { type: 'table', headers: ['Feature', 'Verse', 'Goodreads'], rows: [
        ['Book catalog', 'Open Library search', 'Very large'],
        ['Written reviews', 'Notes per session', 'Yes, extensive'],
        ['Reading timer', 'Yes, live timer', 'No'],
        ['Session tracking', 'Yes', 'No'],
        ['Daily streaks', 'Yes', 'No'],
        ['Normalized units across formats', 'Yes (verses)', 'No'],
        ['Weekly leaderboard', 'Yes', 'No'],
        ['Annual goal', 'Verses or books', 'Books only'],
      ] },
      { type: 'h2', text: 'The bottom line' },
      { type: 'p', text: 'They are complementary as much as competing. Many readers keep Goodreads for discovery and reviews while using Verse for the daily habit: logging sessions, protecting a streak, and racing friends. You can import your Goodreads library into Verse in a couple of minutes to get started.' },
    ],
    faq: [
      { q: 'Can I import my Goodreads library into Verse?', a: 'Yes. Export your library as a CSV from Goodreads, then upload it on the Verse import screen. Your finished, currently-reading, and want-to-read shelves come across.' },
      { q: 'Does Goodreads track reading time?', a: 'No. Goodreads tracks books and progress by page or percent but does not have a built-in reading timer or session log. Verse adds both.' },
      { q: 'Is Verse a Goodreads replacement?', a: 'It depends on what you use Goodreads for. For habit tracking and social competition, Verse can replace it. For a massive review catalog, Goodreads still leads, and many people use both.' },
    ],
  },
  {
    slug: 'verse-vs-storygraph',
    title: 'Verse vs. The StoryGraph: A Reader’s Comparison',
    description:
      'Verse and The StoryGraph are both modern Goodreads alternatives. StoryGraph leans into mood and detailed stats; Verse leans into streaks, session tracking, and social competition.',
    date: '2026-02-18',
    readingTime: '5 min read',
    tag: 'Compare',
    answer:
      'The StoryGraph is best if you want rich per-book stats, mood and pace tracking, and content warnings. Verse is best if you want a live reading timer, daily streaks, format-normalized progress, and a weekly leaderboard to compete with friends.',
    body: [
      { type: 'p', text: 'The StoryGraph and Verse are both independent, modern alternatives to Goodreads, and both are excellent. They just optimize for different kinds of reader.' },
      { type: 'h2', text: 'The StoryGraph in brief' },
      { type: 'p', text: 'The StoryGraph is loved for its analytics: mood tags, pace, page and genre breakdowns, content warnings, and flexible reading challenges. It is a fantastic tool for understanding what and how you read, and it imports cleanly from Goodreads.' },
      { type: 'h2', text: 'Verse in brief' },
      { type: 'p', text: 'Verse treats reading like a trackable, social sport. It centers on the act of reading a session at a time: start the timer, read, log it, keep your streak. Progress is measured in verses so every format is comparable, and a weekly leaderboard plus a friend feed add the accountability that keeps a habit alive.' },
      { type: 'h2', text: 'Side by side' },
      { type: 'table', headers: ['Feature', 'Verse', 'The StoryGraph'], rows: [
        ['Detailed per-book stats', 'Core stats', 'Very detailed'],
        ['Mood and pace tags', 'No', 'Yes'],
        ['Content warnings', 'No', 'Yes'],
        ['Live reading timer', 'Yes', 'No'],
        ['Daily streaks', 'Yes', 'No'],
        ['Weekly leaderboard', 'Yes', 'No'],
        ['Friend feed and props', 'Yes', 'Limited'],
        ['Normalized units across formats', 'Yes (verses)', 'No'],
      ] },
      { type: 'h2', text: 'Which should you pick?' },
      { type: 'p', text: 'If your favorite part of reading is analyzing your taste and stats, The StoryGraph is a joy. If you struggle with consistency and want the pull of a streak and a little friendly competition, Verse is built for exactly that. They can also coexist, and both accept a Goodreads CSV import.' },
    ],
    faq: [
      { q: 'Is Verse or The StoryGraph better?', a: 'Neither is universally better. The StoryGraph wins on detailed reading analytics and mood tracking; Verse wins on habit mechanics like streaks, a live timer, and a social leaderboard.' },
      { q: 'Do both import from Goodreads?', a: 'Yes. Both The StoryGraph and Verse let you import a Goodreads library export CSV so you do not start from scratch.' },
      { q: 'Does The StoryGraph have a leaderboard?', a: 'The StoryGraph focuses on personal stats and buddy reads rather than a competitive weekly leaderboard, which is a core feature of Verse.' },
    ],
  },
  {
    slug: 'best-goodreads-alternatives',
    title: 'The Best Goodreads Alternatives in 2026',
    description:
      'Looking to leave or supplement Goodreads? Here are the best alternatives in 2026, from The StoryGraph to Fable to Verse, and how to choose based on what you want.',
    date: '2026-02-26',
    readingTime: '7 min read',
    tag: 'Compare',
    answer:
      'The best Goodreads alternatives in 2026 are The StoryGraph for analytics, Fable for book clubs and social reading, Bookly for session timing, and Verse for streaks and competing with friends. The right pick depends on whether you want stats, community, or habit and competition.',
    body: [
      { type: 'p', text: 'Goodreads still has the biggest catalog, but many readers want a cleaner interface, better stats, or features it simply does not offer. Here are the strongest alternatives and who each one is for.' },
      { type: 'h2', text: 'The StoryGraph, for analytics lovers' },
      { type: 'p', text: 'Independent and beautifully data-rich, with mood and pace tags, content warnings, and detailed breakdowns. The best choice if you love understanding your reading taste.' },
      { type: 'h2', text: 'Fable, for book clubs' },
      { type: 'p', text: 'Fable centers on social reading and clubs, with curated lists and group discussions. A good pick if community and shared reading are what you are after.' },
      { type: 'h2', text: 'Bookly, for session timing' },
      { type: 'p', text: 'Bookly focuses on timing your reading sessions and building personal stats and quotes. Strong for solo tracking, though it is less social.' },
      { type: 'h2', text: 'Verse, for streaks and competition' },
      { type: 'p', text: 'Verse is the Strava-style option: a live reading timer, daily streaks, an annual verses goal, and a weekly leaderboard where you race the friends you follow. It is built to make reading a habit you keep, not just a log you fill in.' },
      { type: 'h2', text: 'How they compare' },
      { type: 'table', headers: ['App', 'Best for', 'Timer', 'Streaks', 'Leaderboard'], rows: [
        ['The StoryGraph', 'Analytics and mood', 'No', 'No', 'No'],
        ['Fable', 'Book clubs', 'No', 'No', 'No'],
        ['Bookly', 'Solo session timing', 'Yes', 'Limited', 'No'],
        ['Verse', 'Habit and competition', 'Yes', 'Yes', 'Yes'],
      ] },
      { type: 'p', text: 'All of these let you import a Goodreads CSV, so trying one is low-risk. If your goal is to actually read more, rather than just catalog what you read, an app with streaks and social accountability like Verse tends to move the needle most.' },
    ],
    faq: [
      { q: 'What is the best free Goodreads alternative?', a: 'The StoryGraph and Verse both have capable free tiers. The StoryGraph is best for stats; Verse is best for streaks and competing with friends.' },
      { q: 'Why do people leave Goodreads?', a: 'Common reasons include a dated interface, limited statistics, no reading timer, and social features built around reviews rather than habit and competition.' },
      { q: 'Can I move my data off Goodreads?', a: 'Yes. Goodreads lets you export your library as a CSV, which The StoryGraph, Verse, and several other apps can import.' },
    ],
  },
  {
    slug: 'best-reading-tracker-apps',
    title: 'The Best Reading Tracker Apps in 2026, Compared',
    description:
      'A comparison of the best reading tracker apps in 2026, including Goodreads, The StoryGraph, Bookly, Fable, and Verse, with a feature table to help you choose.',
    date: '2026-03-05',
    readingTime: '7 min read',
    tag: 'Compare',
    answer:
      'The best reading tracker app depends on your goal. For the biggest catalog choose Goodreads, for analytics choose The StoryGraph, for solo session timing choose Bookly, for clubs choose Fable, and for streaks and competing with friends choose Verse.',
    body: [
      { type: 'p', text: 'A reading tracker should make logging effortless and show progress you care about. The best one for you depends on whether you value catalog, stats, community, or habit and competition. Here is how the leading apps in 2026 stack up.' },
      { type: 'h2', text: 'The contenders' },
      { type: 'ul', items: [
        'Goodreads: the largest catalog and review community.',
        'The StoryGraph: the best personal reading analytics.',
        'Bookly: session timing and stats for solo readers.',
        'Fable: social reading and book clubs.',
        'Verse: streaks, a live timer, and a weekly leaderboard.',
      ] },
      { type: 'h2', text: 'Feature comparison' },
      { type: 'table', headers: ['App', 'Catalog', 'Timer', 'Streaks', 'Leaderboard', 'Format-fair units'], rows: [
        ['Goodreads', 'Very large', 'No', 'No', 'No', 'No'],
        ['The StoryGraph', 'Large', 'No', 'No', 'No', 'No'],
        ['Bookly', 'Manual', 'Yes', 'Limited', 'No', 'No'],
        ['Fable', 'Curated', 'No', 'No', 'No', 'No'],
        ['Verse', 'Open Library', 'Yes', 'Yes', 'Yes', 'Yes (verses)'],
      ] },
      { type: 'h2', text: 'What makes Verse different' },
      { type: 'p', text: 'Verse is the only option on this list that combines a live reading timer, daily streaks, and a social leaderboard, and it measures progress in verses so every format competes fairly. If your real goal is to build a lasting reading habit, that combination of tracking and accountability is what tends to work.' },
    ],
    faq: [
      { q: 'What is the best reading tracker app in 2026?', a: 'There is no single winner. Goodreads leads on catalog, The StoryGraph on analytics, and Verse on habit features like streaks, a live timer, and a competitive leaderboard.' },
      { q: 'Is there a reading app like Strava?', a: 'Yes. Verse is built around the same idea as Strava: log each session, keep a streak, and compete with friends on a weekly leaderboard.' },
      { q: 'Which reading app is best for building a habit?', a: 'Apps with streaks and social accountability are most effective for habit building. Verse is designed specifically around those mechanics.' },
    ],
  },
];

export function getPost(slug: string): Post | undefined {
  return POSTS.find((p) => p.slug === slug);
}

export function formatPostDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}
