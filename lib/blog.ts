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
      'A practical, research-backed guide to building a daily reading habit: how long it takes, why it is hard, and the five steps (start small, habit-stack, track a streak, go social) that make it stick.',
    date: '2026-01-08',
    readingTime: '9 min read',
    tag: 'Habits',
    answer:
      'To build a reading habit that sticks: read at the same time every day, start with a target so small you cannot fail (even 10 pages or two minutes), anchor it to an existing routine like your morning coffee, read books you actually enjoy, and track a streak so you can see the chain you do not want to break. Most habits take about two to five months to feel automatic, so consistency matters far more than volume.',
    body: [
      { type: 'p', text: 'Most people do not fail to read because they dislike reading. They fail because reading competes with a phone that is engineered to be effortless. The fix is not willpower. It is design: make reading small, obvious, enjoyable, and rewarding enough that it wins the competition for your attention. This guide covers exactly how, backed by what the research actually says.' },
      { type: 'h2', text: 'Why is building a reading habit so hard?' },
      { type: 'p', text: 'Reading has three disadvantages against your phone. It requires sustained attention, it is usually done alone, and its rewards are slow and invisible. A social feed gives you a hit in seconds; a book pays off over hours and days. Left untracked and unsupported, reading quietly loses that fight, which is why so many people own more unread books than read ones.' },
      { type: 'p', text: 'The good news is that the same behavioral science that makes apps addictive can be turned toward reading. You just have to build the cues, the friction reduction, and the feedback loops on purpose.' },
      { type: 'h2', text: 'How long does it take to form a reading habit?' },
      { type: 'p', text: 'You may have heard it takes 21 days or exactly 66 days. The honest answer is that it varies. A 2024 systematic review of habit-formation studies found that a new habit can begin forming within about two months, but locking it in typically takes anywhere from two to five months depending on the person and the behavior. The takeaway: judge your progress in months, not days, and do not quit in week two because it still feels like effort.' },
      { type: 'h2', text: 'Step 1: Start absurdly small' },
      { type: 'p', text: 'A new habit should feel almost too easy to skip. Commit to 10 pages a day, or even two minutes. Habit experts, including James Clear, consistently recommend shrinking a new behavior until it is trivial. The point of the first month is not volume, it is showing up. Once the routine is automatic, the page count climbs on its own.' },
      { type: 'h2', text: 'Step 2: Anchor it to something you already do' },
      { type: 'p', text: 'Habits form fastest when they piggyback on an existing cue, a technique called habit stacking. Try "after I pour my morning coffee, I read 10 pages" or "after I get into bed, I read one chapter." The existing action becomes the reminder, so you never have to rely on motivation or memory.' },
      { type: 'h2', text: 'Step 3: Read books you actually enjoy' },
      { type: 'p', text: 'The fastest way to kill a young reading habit is to force yourself through a book you find boring out of obligation. Give yourself permission to abandon books. If literary fiction is a slog, read thrillers, memoir, or fantasy. A finished page-turner builds the habit; an unfinished classic breaks it.' },
      { type: 'h2', text: 'Step 4: Make the streak visible' },
      { type: 'p', text: 'A visible streak turns an abstract intention into a concrete chain you do not want to break. This is the same mechanic that makes fitness apps work, and it leverages loss aversion: once you have 12 days in a row, day 13 gets easier, not harder, because breaking the chain now feels like a loss.' },
      { type: 'h2', text: 'Step 5: Make it social' },
      { type: 'p', text: 'Accountability is one of the strongest predictors of whether a habit lasts. Reading has always been solitary, which is exactly why it is so easy to quietly drop. When friends can see your sessions and you can see theirs, a little friendly competition does what willpower cannot. This is the core idea behind Verse: it turns pages into progress you can see, share, and compete on, with a weekly leaderboard and a friend feed.' },
      { type: 'h2', text: 'How many pages should you read a day?' },
      { type: 'p', text: 'Start with a number you will never skip, then let it grow. As a benchmark, 20 pages a day adds up to more than 7,000 pages a year, or roughly 24 to 30 average books. But on day one, even 10 pages is plenty. The goal of the first month is a perfect attendance record, not a high page count.' },
      { type: 'h2', text: 'Why bother? The benefits are real' },
      { type: 'p', text: 'Daily reading is one of the highest-return habits you can build. A Yale study found that people who read books 30 minutes a day lived on average almost two years longer than non-readers. Research associated with the Mayo Clinic links regular reading later in life to a meaningfully lower risk of cognitive decline. A Cambridge study of thousands of adolescents found that regular reading was associated with differences in brain structure in regions tied to memory and attention. Reading is not just enjoyable; it compounds.' },
      { type: 'h2', text: 'What if you fall off?' },
      { type: 'p', text: 'You will miss days. Everyone does. The rule that separates people who keep the habit from people who lose it is simple: never miss twice. One missed day is a blip. Two in a row is the start of a new pattern. When you slip, restart the very next day, and keep your daily minimum low enough that even a busy day can clear the bar.' },
      { type: 'h2', text: 'Key takeaways' },
      { type: 'ul', items: [
        'Consistency beats volume: a perfect attendance record at 10 pages a day beats sporadic hour-long binges.',
        'Anchor reading to an existing routine so the cue is automatic.',
        'Track a streak to turn intention into a chain you protect.',
        'Add accountability, ideally social, to keep going when motivation dips.',
        'Expect two to five months before it feels effortless, and never miss twice.',
      ] },
    ],
    faq: [
      { q: 'How long does it take to build a reading habit?', a: 'A 2024 review of habit-formation research found new habits begin forming within about two months, with two to five months being typical to fully lock in. Reading at the same time daily and tracking a streak both speed this up.' },
      { q: 'How many pages should I read a day to start?', a: 'Start with a target small enough that you will never skip it, such as 10 pages or 15 minutes. Consistency matters far more than volume in the first month. Twenty pages a day is a strong long-term benchmark, worth about 24 to 30 books a year.' },
      { q: 'What is the best time of day to read?', a: 'The best time is whatever you can repeat daily. Many readers succeed by anchoring reading to a fixed cue like morning coffee, a commute, or getting into bed, so the routine becomes automatic.' },
      { q: 'How do I stop getting distracted by my phone while reading?', a: 'Reduce friction for reading and add friction for the phone: keep a book physically nearby, put the phone in another room or in focus mode, and stack reading onto an existing routine so you do not have to decide in the moment.' },
      { q: 'Should I finish every book I start?', a: 'No. Abandoning books you dislike protects the habit. Forcing yourself through a boring book is one of the most common reasons people stop reading altogether.' },
      { q: 'Does tracking my reading actually help?', a: 'Yes. Tracking creates a visible feedback loop, and streaks add loss aversion. When tracking is social, accountability makes the habit far more durable. Apps like Verse are built around exactly these mechanics.' },
    ],
  },
  {
    slug: 'how-many-books-per-year',
    title: 'How Many Books Can You Realistically Read in a Year?',
    description:
      'The average American reads about 12.6 books a year, but the median is far lower. Here is the real data, the simple math behind how many books you can read, and how to set a goal you will actually hit.',
    date: '2026-01-15',
    readingTime: '8 min read',
    tag: 'Goals',
    answer:
      'The average American reads about 12.6 books a year according to Gallup, though the median is closer to 4 because a small group of heavy readers pulls the average up. Reading just 20 pages a day adds up to roughly 24 to 30 books a year. At 30 minutes a day, most readers finish 25 to 40 books. Small daily consistency beats occasional binges.',
    body: [
      { type: 'p', text: 'The question "how many books should I read in a year" has no universal answer, but the data and the math are surprisingly encouraging. You do not need to read fast or read for hours. You need to read a little, every day.' },
      { type: 'h2', text: 'How many books does the average person read per year?' },
      { type: 'p', text: 'According to a Gallup survey, Americans read an average of about 12.6 books in a year, down from around 15.6 books in 2016. But averages are misleading here. The median is closer to four books, because a large share of adults finish almost nothing while a small group of voracious readers finish 30, 50, or 100 and drag the mean upward. Gallup also found women read more than men on average (roughly 15.7 versus 9.5). Internationally, UK adults average around 10 books a year, and some surveys put India near four.' },
      { type: 'p', text: 'The practical lesson: the bar for being an above-average reader is genuinely low. A steady habit puts you ahead of most people quickly.' },
      { type: 'h2', text: 'The simple math of reading more' },
      { type: 'p', text: 'The average novel is around 90,000 words, or roughly 300 pages. The average adult reads about 200 to 250 words per minute. That means a typical book takes 6 to 8 hours of reading time. From there the arithmetic is friendly:' },
      { type: 'ul', items: [
        '20 pages a day is about 7,300 pages a year, or roughly 24 to 30 average books.',
        '30 minutes a day is about 180 hours a year, or roughly 25 to 40 books.',
        'One hour a day can comfortably reach 50 or more books a year.',
      ] },
      { type: 'h2', text: 'How many books can you read if you read 20 pages a day?' },
      { type: 'p', text: 'Twenty pages a day is the single most popular starting benchmark, and for good reason. It takes most people 20 to 30 minutes, it is easy to fit into a morning or a bedtime, and over a year it produces more books than the average person reads in two or three years. If you do nothing else, read 20 pages a day.' },
      { type: 'h2', text: 'Why pages make comparison unfair' },
      { type: 'p', text: 'A page is not a fixed unit. A page of a large-print paperback holds far fewer words than a dense hardcover, and audiobooks have no pages at all. That is why Verse measures in verses, where one verse equals 250 words. It levels every format, so your goal and your friends\' goals are actually comparable whether you read on Kindle, paperback, or audio.' },
      { type: 'h2', text: 'How do I set a reading goal I will actually hit?' },
      { type: 'p', text: 'Pick a number that feels like a gentle stretch, not a punishment. A realistic annual goal you exceed is far more motivating than an ambitious one you abandon in February. Convert it to a daily number so you always know if you are on track: a 30-book year is roughly one book every 12 days, or about 25 pages a day. Track your pace, and let the daily number, not a December panic, tell you how you are doing.' },
      { type: 'h2', text: 'Key takeaways' },
      { type: 'ul', items: [
        'The average American reads about 12.6 books a year; the median is around 4.',
        '20 pages a day yields roughly 24 to 30 books a year.',
        'A typical book is about 6 to 8 hours of reading time.',
        'Normalized units like verses make cross-format goals fair.',
        'Set a goal you will exceed, then track the daily pace it implies.',
      ] },
    ],
    faq: [
      { q: 'How many books does the average person read per year?', a: 'Gallup measured an average of about 12.6 books per year for American adults, down from roughly 15.6 in 2016. The median is closer to 4, because heavy readers pull the average up.' },
      { q: 'How many books can I read if I read 20 pages a day?', a: 'Twenty pages a day is roughly 7,300 pages a year, which works out to about 24 to 30 average-length books.' },
      { q: 'Is reading 50 books a year a lot?', a: 'Yes. Fifty books a year is well above the average and requires roughly an hour of reading a day. It is very achievable with a consistent daily habit, but it is far more than most people read.' },
      { q: 'How long does it take to read one book?', a: 'A typical 300-page, 90,000-word book takes most people about 6 to 8 hours of reading time at an average pace of 200 to 250 words per minute.' },
      { q: 'Do audiobooks count as reading?', a: 'For habit and comprehension purposes, yes. Verse counts audiobook listening toward your totals by converting time into verses, so every format contributes to your goal.' },
      { q: 'What is a good reading goal for a beginner?', a: 'Start with 12 books a year, or one a month. It is a meaningful but achievable target that builds the habit without pressure, and you can raise it once reading feels automatic.' },
    ],
  },
  {
    slug: 'what-is-a-reading-streak',
    title: 'What Is a Reading Streak, and Why Does It Keep You Reading?',
    description:
      'A reading streak is the number of consecutive days you have read. Here is the psychology behind why streaks work, how the "don\'t break the chain" method builds habits, and how to keep yours alive.',
    date: '2026-01-22',
    readingTime: '6 min read',
    tag: 'Habits',
    answer:
      'A reading streak is the count of consecutive days you have logged a reading session. Streaks work because they turn an abstract goal into a visible chain you feel motivated to protect, tapping into loss aversion and the "don\'t break the chain" method. Once your streak has value, each additional day gets easier, not harder.',
    body: [
      { type: 'p', text: 'A reading streak is simple: read at least a little every day, and your streak grows by one. Miss a day, and it resets. That tiny bit of pressure is deceptively powerful, and it is one of the most effective tools available for building a lasting reading habit.' },
      { type: 'h2', text: 'Why do reading streaks work?' },
      { type: 'p', text: 'Streaks tap into a well-documented psychological effect called loss aversion: people feel the pain of losing something more strongly than the pleasure of gaining it. Once you have a 15-day streak, breaking it feels like losing something you built, so you protect it. The chain becomes its own reward, independent of the reading itself. This is the same reason streak counters are central to language apps, fitness trackers, and meditation apps.' },
      { type: 'h2', text: 'What is the "don\'t break the chain" method?' },
      { type: 'p', text: 'Popularized as a productivity technique often attributed to comedians who wrote every day, the idea is to do a small amount of the habit daily and mark it on a calendar. The unbroken chain of marks becomes something you are reluctant to interrupt. A reading streak is exactly this method, automated: instead of an X on a wall calendar, your streak count does the motivating for you.' },
      { type: 'h2', text: 'How do you keep a reading streak alive?' },
      { type: 'ul', items: [
        'Set a low daily minimum, so even a busy day still counts.',
        'Read at a consistent time so the habit has a home in your routine.',
        'Keep a short book or a reading app on your phone for days you are pressed for time.',
        'Let friends see your streak, so there is a small social cost to breaking it.',
        'Plan for travel and hard days in advance, so they do not catch you at midnight.',
      ] },
      { type: 'h2', text: 'What happens when a streak breaks?' },
      { type: 'p', text: 'A missed day resets your current streak to zero, and that sting is normal. The key is to not let one miss become two. Your longest streak is still yours as a personal record, and rebuilding is always faster the second time because the underlying routine is already partly in place. Some apps offer a streak freeze or grace day to protect against a single unavoidable miss; used sparingly, it keeps a bad day from erasing months of momentum.' },
      { type: 'h2', text: 'Do reading streaks actually make you read more?' },
      { type: 'p', text: 'Yes, for most people. A streak converts a vague intention ("I should read more") into a concrete, daily, measurable commitment with a visible cost to failure. In Verse, your streak is front and center, milestone streaks earn badges, and your friends can see when you are on a roll. That combination of visibility and accountability is what turns a few good days into months of consistent reading.' },
      { type: 'h2', text: 'Key takeaways' },
      { type: 'ul', items: [
        'A reading streak is your count of consecutive days read.',
        'Streaks work through loss aversion and the "don\'t break the chain" method.',
        'Keep the daily minimum low so busy days still count.',
        'Never miss twice; one slip is a blip, two is a pattern.',
      ] },
    ],
    faq: [
      { q: 'What counts as reading for a streak?', a: 'In Verse, logging a reading session of at least a few minutes counts toward your streak for that day. The goal is consistency, so even a short session keeps the chain alive.' },
      { q: 'What happens if I miss a day?', a: 'A missed day resets your current streak to zero, but your longest streak is saved as a personal record. Setting a low daily minimum, and using a streak freeze if available, is the best way to avoid accidental resets.' },
      { q: 'Do reading streaks actually work?', a: 'Yes. Streaks leverage loss aversion and the "don\'t break the chain" method, both well supported as tools for building consistent daily habits.' },
      { q: 'How long should my reading streak be?', a: 'Any streak is progress, but common milestones are 7, 30, 100, and 365 days. Each milestone is a meaningful marker, and in Verse they earn badges.' },
      { q: 'Are reading streaks bad or stressful?', a: 'For most people they are motivating, not stressful, as long as the daily minimum is small. If a streak starts to cause anxiety, lower the bar so any reading counts, and remember that missing a day is recoverable.' },
    ],
  },
  {
    slug: 'how-to-track-your-reading',
    title: 'The Best Way to Track Your Reading in 2026',
    description:
      'From spreadsheets to reading tracker apps, here is how to track your reading effectively in 2026, which metrics actually matter, and why tracking helps you read more.',
    date: '2026-02-02',
    readingTime: '7 min read',
    tag: 'Guides',
    answer:
      'The best way to track your reading is to log each session as you finish it, capturing pages and time, then follow a weekly total, a daily streak, and an annual goal. A dedicated reading tracker app beats a spreadsheet because it does the math automatically and can add social accountability, which is what actually helps you read more.',
    body: [
      { type: 'p', text: 'Tracking your reading is one of the highest-leverage things you can do to read more, because it creates a feedback loop. You see progress, progress feels good, and that feeling pulls you back to the book. Here is how to do it well in 2026.' },
      { type: 'h2', text: 'What should you track?' },
      { type: 'p', text: 'Do not track everything. Track the few metrics that drive the habit:' },
      { type: 'ul', items: [
        'Sessions: pages read and time spent, logged as you go.',
        'A weekly total, so you can see momentum build.',
        'A streak, to reward consistency.',
        'An annual goal, to give the year direction.',
      ] },
      { type: 'p', text: 'Optional extras like mood, format, and ratings add color, but the four above are the engine.' },
      { type: 'h2', text: 'Spreadsheet vs. reading tracker app: which is better?' },
      { type: 'p', text: 'A spreadsheet is free and endlessly flexible, but you have to build every formula, and most people quietly stop updating theirs by March. A dedicated reading tracker app removes the friction: it does the math, shows your trends, and, crucially, can add the social accountability a spreadsheet never will. If your goal is simply to record data, a spreadsheet is fine. If your goal is to actually read more, an app with streaks and a social layer tends to win.' },
      { type: 'h2', text: 'Why normalized units matter' },
      { type: 'p', text: 'If you track raw pages, you cannot fairly compare a paperback to a Kindle edition to an audiobook, because a page is not a consistent amount of reading. Verse solves this by measuring in verses, where one verse is 250 words. Every format maps onto the same scale, so your stats and your leaderboard are honest.' },
      { type: 'h2', text: 'The 2026 reading tracker landscape' },
      { type: 'p', text: 'The space has grown well beyond Goodreads. The StoryGraph crossed five million readers in early 2026 and is the favorite of data-minded readers. Fable focuses on clubs and social reading. Bookly specializes in session timing. Hardcover offers a polished, modern all-purpose tracker. Verse takes the Strava approach: a live timer, streaks, and a weekly leaderboard to compete with friends. Most of these, including Verse, let you import a Goodreads library CSV, so switching or trying one is low-risk.' },
      { type: 'h2', text: 'How do you make tracking effortless?' },
      { type: 'p', text: 'The best tracking system is the one you actually keep up with. Verse is built around a one-tap live timer and a quick manual log, so recording a session takes seconds. From there it handles the totals, the streak, the goal ring, and the feed automatically, which is the difference between a system you maintain for a week and one you keep for a year.' },
      { type: 'h2', text: 'Key takeaways' },
      { type: 'ul', items: [
        'Track sessions, a weekly total, a streak, and an annual goal.',
        'Apps beat spreadsheets for consistency and accountability.',
        'Normalized units (verses) make cross-format tracking fair.',
        'Effortless logging is what makes tracking last.',
      ] },
    ],
    faq: [
      { q: 'What is the best app to track reading?', a: 'The best reading tracker is one that makes logging effortless and shows progress you care about. Verse focuses on fast session logging, streaks, normalized verse units across formats, and a social leaderboard; The StoryGraph is best for detailed analytics.' },
      { q: 'Should I track pages or time?', a: 'Both are useful. Pages measure output and time measures effort. Verse captures both and also converts them into verses so different formats are comparable.' },
      { q: 'Does tracking reading help you read more?', a: 'Yes. Tracking creates a visible feedback loop and, when it is social, adds accountability. Both are strongly associated with sticking to a habit.' },
      { q: 'Is a reading spreadsheet good enough?', a: 'A spreadsheet works if you are disciplined, but most people stop updating them. An app removes the manual math and adds streaks and social features that a spreadsheet cannot.' },
      { q: 'Can I track audiobooks?', a: 'Yes. Good trackers let you log listening time. Verse converts audiobook time into verses so audio counts toward the same goal as print and ebooks.' },
    ],
  },
  {
    slug: 'verse-vs-goodreads',
    title: 'Verse vs. Goodreads: Which Reading Tracker Is Right for You? (2026)',
    description:
      'A fair 2026 comparison of Verse and Goodreads. Goodreads has 150M+ users, the biggest catalog, and reviews; Verse focuses on session tracking, streaks, format-fair verses, and a weekly leaderboard.',
    date: '2026-02-10',
    readingTime: '8 min read',
    tag: 'Compare',
    answer:
      'Choose Goodreads if you mainly want the largest book catalog, written reviews, and a huge community (over 150 million users). Choose Verse if you want to track reading sessions and time, keep a daily streak, measure progress in format-fair verses, and compete with friends on a weekly leaderboard. Many readers use Goodreads for discovery and Verse for the daily habit.',
    body: [
      { type: 'p', text: 'Goodreads and Verse both help you track reading, but they were built for different jobs. Goodreads is a catalog and review network. Verse is a habit and competition tracker, closer in spirit to Strava than to a book database. Here is an honest comparison to help you pick, or decide to use both.' },
      { type: 'h2', text: 'What is Goodreads best at?' },
      { type: 'p', text: 'Goodreads launched in 2007 and was acquired by Amazon in 2013. With more than 150 million registered users, it is by far the largest book-tracking community on the internet, and its strengths follow from that scale:' },
      { type: 'ul', items: [
        'The largest book catalog and rating database anywhere.',
        'Written reviews and an enormous, established community.',
        'Shelves for organizing read, currently-reading, and want-to-read titles.',
        'An annual Reading Challenge based on number of books finished.',
        'Kindle sync, since it is owned by Amazon.',
      ] },
      { type: 'p', text: 'Its weaknesses are equally well known. As of 2026 Goodreads still has no half-star ratings despite years of requests, no reading timer, limited statistics, and an interface many users describe as dated and buggy. It only added a "did not finish" shelf in 2026. Its social features are built around reviews rather than friendly competition.' },
      { type: 'h2', text: 'What is Verse built for?' },
      { type: 'p', text: 'Verse is designed around the act of reading itself and the habit loop that keeps you doing it:' },
      { type: 'ul', items: [
        'A live reading timer and quick manual logging for individual sessions.',
        'Daily streaks and milestone badges that reward consistency.',
        'Verses, a normalized unit where one verse equals 250 words, so paperback, Kindle, and audiobook progress are directly comparable.',
        'A weekly leaderboard, a friend feed, and props on each other\'s sessions.',
        'An annual goal measured in verses, not just a raw book count.',
      ] },
      { type: 'h2', text: 'Verse vs. Goodreads: side by side' },
      { type: 'table', headers: ['Feature', 'Verse', 'Goodreads'], rows: [
        ['Community size', 'New and growing', '150M+ users'],
        ['Book catalog', 'Open Library search', 'Very large'],
        ['Written reviews', 'Notes per session', 'Yes, extensive'],
        ['Reading timer', 'Yes, live timer', 'No'],
        ['Session tracking', 'Yes', 'No'],
        ['Daily streaks', 'Yes', 'No'],
        ['Format-fair units', 'Yes (verses)', 'No'],
        ['Weekly leaderboard', 'Yes', 'No'],
        ['Annual goal', 'Verses or books', 'Books only'],
        ['Owned by', 'Independent', 'Amazon'],
      ] },
      { type: 'h2', text: 'Should you switch from Goodreads to Verse?' },
      { type: 'p', text: 'They are complementary as much as competing. Many readers keep Goodreads for discovery and its deep review catalog while using Verse for the daily habit: logging sessions, protecting a streak, and racing friends. You can import your Goodreads library into Verse in a couple of minutes with a CSV export, so trying it costs you nothing and you do not lose your history.' },
      { type: 'h2', text: 'The bottom line' },
      { type: 'p', text: 'If you want the biggest catalog and the most reviews, Goodreads still leads. If you want a tool that actually helps you read more, through session tracking, streaks, and social competition, Verse is built for that specific job.' },
    ],
    faq: [
      { q: 'Can I import my Goodreads library into Verse?', a: 'Yes. Export your library as a CSV from Goodreads (My Books, then Import and export), then upload it on the Verse import screen. Your finished, currently-reading, and want-to-read shelves come across.' },
      { q: 'Does Goodreads track reading time?', a: 'No. Goodreads tracks books and progress by page or percent but has no built-in reading timer or session log. Verse adds both.' },
      { q: 'Is Verse a Goodreads replacement?', a: 'It depends on what you use Goodreads for. For habit tracking and social competition, Verse can replace it. For a massive review catalog, Goodreads still leads, and many people use both.' },
      { q: 'How many users does Goodreads have?', a: 'Goodreads has more than 150 million registered users, making it by far the largest book-tracking community.' },
      { q: 'Does Goodreads have half-star ratings?', a: 'As of 2026, no. Goodreads still uses whole-star ratings despite long-running community requests. If granular ratings matter to you, The StoryGraph offers quarter-stars.' },
    ],
  },
  {
    slug: 'verse-vs-storygraph',
    title: 'Verse vs. The StoryGraph: An Honest Comparison (2026)',
    description:
      'Verse and The StoryGraph are both modern Goodreads alternatives. StoryGraph (5M+ readers) leads on analytics, mood and pace tracking, and quarter-star ratings; Verse leads on streaks, a live timer, and social competition.',
    date: '2026-02-18',
    readingTime: '7 min read',
    tag: 'Compare',
    answer:
      'The StoryGraph is best if you want rich per-book analytics, mood and pace tracking, quarter-star ratings, and content warnings. Verse is best if you want a live reading timer, daily streaks, format-normalized progress, and a weekly leaderboard to compete with friends. Both are independent and both import from Goodreads.',
    body: [
      { type: 'p', text: 'The StoryGraph and Verse are both independent, modern alternatives to Goodreads, and both are genuinely good. They simply optimize for different kinds of reader. Here is a fair comparison.' },
      { type: 'h2', text: 'What is The StoryGraph best at?' },
      { type: 'p', text: 'The StoryGraph crossed five million readers in early 2026, growing fastest whenever Goodreads frustrated its users. It is beloved for its analytics: pages read per month, genre breakdowns, average pace, a physical-ebook-audiobook format split, and a graph of the moods that showed up most across your year. It uses quarter-star ratings (0.25 increments), offers content warnings, and is an independent, Black woman-owned company. Mood and pace tagging is the single feature its users mention most when explaining why they switched. It is free, with an optional paid Plus tier (about $49.99 a year) for deeper stats.' },
      { type: 'h2', text: 'What is Verse best at?' },
      { type: 'p', text: 'Verse treats reading like a trackable, social sport. It centers on the act of reading a session at a time: start the timer, read, log it, keep your streak. Progress is measured in verses so every format is comparable, and a weekly leaderboard plus a friend feed add the accountability that keeps a habit alive. Where The StoryGraph helps you understand your reading, Verse is built to help you do more of it.' },
      { type: 'h2', text: 'Verse vs. The StoryGraph: side by side' },
      { type: 'table', headers: ['Feature', 'Verse', 'The StoryGraph'], rows: [
        ['Detailed per-book stats', 'Core stats', 'Very detailed'],
        ['Mood and pace tags', 'No', 'Yes'],
        ['Content warnings', 'No', 'Yes'],
        ['Rating granularity', 'Notes + 5-star', 'Quarter-stars'],
        ['Live reading timer', 'Yes', 'No'],
        ['Daily streaks', 'Yes', 'No'],
        ['Weekly leaderboard', 'Yes', 'Limited'],
        ['Friend feed and props', 'Yes', 'Limited'],
        ['Format-fair units', 'Yes (verses)', 'No'],
        ['Imports from Goodreads', 'Yes', 'Yes'],
      ] },
      { type: 'h2', text: 'Which should you choose?' },
      { type: 'p', text: 'If your favorite part of reading is analyzing your taste and stats, The StoryGraph is a joy and hard to beat. If you struggle with consistency and want the pull of a streak and a little friendly competition, Verse is built for exactly that. They can also coexist happily, and both accept a Goodreads CSV import, so you can try each without losing your history.' },
    ],
    faq: [
      { q: 'Is Verse or The StoryGraph better?', a: 'Neither is universally better. The StoryGraph wins on detailed reading analytics, mood tracking, and quarter-star ratings; Verse wins on habit mechanics like streaks, a live timer, and a social leaderboard.' },
      { q: 'How many users does The StoryGraph have?', a: 'The StoryGraph crossed five million readers in early 2026, growing quickly as readers looked for a Goodreads alternative.' },
      { q: 'Do both import from Goodreads?', a: 'Yes. Both The StoryGraph and Verse let you import a Goodreads library export CSV, so you do not start from scratch.' },
      { q: 'Is The StoryGraph free?', a: 'Yes, The StoryGraph is free, with an optional paid Plus tier (around $49.99 a year) that unlocks more detailed statistics and recommendations.' },
      { q: 'Does The StoryGraph have a leaderboard?', a: 'The StoryGraph focuses on personal stats, challenges, and buddy reads rather than a competitive weekly leaderboard, which is a core feature of Verse.' },
    ],
  },
  {
    slug: 'best-goodreads-alternatives',
    title: 'The 6 Best Goodreads Alternatives in 2026',
    description:
      'Looking to leave or supplement Goodreads? Here are the six best alternatives in 2026, from The StoryGraph to Fable, Hardcover, Bookly, Bookmory, and Verse, with who each one is for.',
    date: '2026-02-26',
    readingTime: '9 min read',
    tag: 'Compare',
    answer:
      'The best Goodreads alternatives in 2026 are The StoryGraph for analytics, Fable for book clubs, Hardcover for a polished all-purpose tracker, Bookly for session timing, Bookmory for a minimalist reading journal, and Verse for streaks and competing with friends. The right pick depends on whether you want stats, community, or habit and competition.',
    body: [
      { type: 'p', text: 'Goodreads still has the biggest catalog and 150 million users, but many readers want a cleaner interface, better stats, or features it simply does not offer, like a reading timer or half-star ratings. Here are the strongest alternatives in 2026 and who each one is for. Nearly all of them import a Goodreads CSV, so trying one is low-risk.' },
      { type: 'h2', text: '1. The StoryGraph, for analytics lovers' },
      { type: 'p', text: 'Independent and beautifully data-rich, with mood and pace tags, content warnings, quarter-star ratings, and detailed charts. It passed five million readers in early 2026 and is the go-to for readers who love understanding their taste. Free, with an optional paid tier.' },
      { type: 'h2', text: '2. Fable, for book clubs' },
      { type: 'p', text: 'Fable centers on social reading and clubs, with curated lists and group discussions, and was acquired by Scribd in 2025. A strong pick if community and shared reading are what you are after.' },
      { type: 'h2', text: '3. Hardcover, for a polished all-rounder' },
      { type: 'p', text: 'Hardcover is a modern, well-designed general tracker that fixes many of Goodreads\' interface and stats complaints while keeping a familiar shelf-and-review model. A good default if you want a cleaner Goodreads.' },
      { type: 'h2', text: '4. Bookly, for session timing' },
      { type: 'p', text: 'Bookly focuses on timing your reading sessions and building personal stats, quotes, and reading-time insights. Strong for solo tracking and habit building, though it is less social and its full features are paid.' },
      { type: 'h2', text: '5. Bookmory, for a minimalist journal' },
      { type: 'p', text: 'Bookmory is a clean, journal-style tracker for readers who want to log books and sessions without a social feed. A calm, private option.' },
      { type: 'h2', text: '6. Verse, for streaks and competition' },
      { type: 'p', text: 'Verse is the Strava-style option: a live reading timer, daily streaks, an annual verses goal, and a weekly leaderboard where you race the friends you follow. Progress is measured in verses (250 words each) so every format competes fairly. It is built to make reading a habit you keep, not just a log you fill in.' },
      { type: 'h2', text: 'How the Goodreads alternatives compare' },
      { type: 'table', headers: ['App', 'Best for', 'Timer', 'Streaks', 'Leaderboard'], rows: [
        ['The StoryGraph', 'Analytics and mood', 'No', 'No', 'No'],
        ['Fable', 'Book clubs', 'No', 'No', 'No'],
        ['Hardcover', 'Polished all-rounder', 'No', 'No', 'No'],
        ['Bookly', 'Solo session timing', 'Yes', 'Limited', 'No'],
        ['Bookmory', 'Minimalist journal', 'Yes', 'Limited', 'No'],
        ['Verse', 'Habit and competition', 'Yes', 'Yes', 'Yes'],
      ] },
      { type: 'p', text: 'If your goal is to actually read more, rather than just catalog what you read, an app with streaks and social accountability like Verse tends to move the needle most. If your goal is stats and reviews, The StoryGraph and Hardcover are excellent.' },
    ],
    faq: [
      { q: 'What is the best free Goodreads alternative?', a: 'The StoryGraph and Verse both have capable free tiers. The StoryGraph is best for stats; Verse is best for streaks and competing with friends.' },
      { q: 'Why do people leave Goodreads?', a: 'Common reasons include a dated and buggy interface, limited statistics, no reading timer, no half-star ratings, and social features built around reviews rather than habit and competition.' },
      { q: 'Can I move my data off Goodreads?', a: 'Yes. Goodreads lets you export your library as a CSV, which The StoryGraph, Verse, Hardcover, and several other apps can import.' },
      { q: 'What replaced Goodreads for most readers?', a: 'The StoryGraph is the most popular direct replacement for analytics-focused readers, while apps like Verse, Fable, and Hardcover serve readers who want habit tracking, clubs, or a cleaner interface respectively.' },
      { q: 'Is there a Goodreads alternative with a reading timer?', a: 'Yes. Verse and Bookly both offer reading timers, which Goodreads does not have. Verse pairs its timer with streaks and a leaderboard.' },
    ],
  },
  {
    slug: 'best-reading-tracker-apps',
    title: 'The 6 Best Reading Tracker Apps in 2026, Compared',
    description:
      'A comparison of the best reading tracker apps in 2026, including Goodreads, The StoryGraph, Hardcover, Bookly, Fable, and Verse, with a feature table to help you choose the right one.',
    date: '2026-03-05',
    readingTime: '9 min read',
    tag: 'Compare',
    answer:
      'The best reading tracker app depends on your goal. For the biggest catalog choose Goodreads, for analytics choose The StoryGraph, for a polished all-rounder choose Hardcover, for solo session timing choose Bookly, for clubs choose Fable, and for streaks and competing with friends choose Verse.',
    body: [
      { type: 'p', text: 'A reading tracker should make logging effortless and show progress you care about. The best one for you depends on whether you value catalog, stats, community, or habit and competition. Here is how the leading apps in 2026 stack up.' },
      { type: 'h2', text: 'What makes a good reading tracker app?' },
      { type: 'p', text: 'The best reading trackers share a few traits: logging is fast enough that you actually keep it up, the metrics shown are motivating rather than just decorative, and there is some mechanism, whether stats, streaks, or social features, that pulls you back to the book. Catalog size and import support matter too, so you are not starting from zero.' },
      { type: 'h2', text: 'The contenders in 2026' },
      { type: 'ul', items: [
        'Goodreads: the largest catalog and review community, with 150M+ users.',
        'The StoryGraph: the best personal reading analytics, 5M+ readers.',
        'Hardcover: a polished, modern all-purpose tracker.',
        'Bookly: session timing and stats for solo readers.',
        'Fable: social reading and book clubs, now part of Scribd.',
        'Verse: streaks, a live timer, and a weekly leaderboard.',
      ] },
      { type: 'h2', text: 'Reading tracker apps compared' },
      { type: 'table', headers: ['App', 'Catalog', 'Timer', 'Streaks', 'Leaderboard', 'Format-fair units'], rows: [
        ['Goodreads', 'Very large', 'No', 'No', 'No', 'No'],
        ['The StoryGraph', 'Large', 'No', 'No', 'No', 'No'],
        ['Hardcover', 'Large', 'No', 'No', 'No', 'No'],
        ['Bookly', 'Manual', 'Yes', 'Limited', 'No', 'No'],
        ['Fable', 'Curated', 'No', 'No', 'No', 'No'],
        ['Verse', 'Open Library', 'Yes', 'Yes', 'Yes', 'Yes (verses)'],
      ] },
      { type: 'h2', text: 'What makes Verse different?' },
      { type: 'p', text: 'Verse is the only option on this list that combines a live reading timer, daily streaks, and a social leaderboard, and it measures progress in verses (250 words each) so every format competes fairly. If your real goal is to build a lasting reading habit rather than just catalog books, that combination of tracking and accountability is what tends to work.' },
      { type: 'h2', text: 'Which reading tracker should you pick?' },
      { type: 'ul', items: [
        'Want the biggest catalog and most reviews? Goodreads.',
        'Love charts, moods, and stats? The StoryGraph.',
        'Want a cleaner, modern Goodreads? Hardcover.',
        'Read solo and love a timer? Bookly.',
        'Here for book clubs? Fable.',
        'Want streaks and to compete with friends? Verse.',
      ] },
    ],
    faq: [
      { q: 'What is the best reading tracker app in 2026?', a: 'There is no single winner. Goodreads leads on catalog, The StoryGraph on analytics, Hardcover on interface, and Verse on habit features like streaks, a live timer, and a competitive leaderboard.' },
      { q: 'Is there a reading app like Strava?', a: 'Yes. Verse is built around the same idea as Strava: log each session, keep a streak, and compete with friends on a weekly leaderboard.' },
      { q: 'Which reading app is best for building a habit?', a: 'Apps with streaks and social accountability are most effective for habit building. Verse is designed specifically around those mechanics, and Bookly is a strong solo option.' },
      { q: 'Are reading tracker apps free?', a: 'Most have a free tier. Goodreads is free, The StoryGraph and Verse have capable free tiers, and apps like Bookly and The StoryGraph offer paid upgrades for advanced features.' },
      { q: 'Can I switch reading trackers without losing my data?', a: 'Usually yes. Goodreads exports a CSV that The StoryGraph, Verse, Hardcover, and others can import, so you can move or try apps without starting over.' },
    ],
  },
];

export function getPost(slug: string): Post | undefined {
  return POSTS.find((p) => p.slug === slug);
}

export function formatPostDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}
