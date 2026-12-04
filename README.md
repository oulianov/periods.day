# periods.day

This is the source code of [periods.day](https://periods.day), a free menstrual cycle tracker that doesn't collect your data.

Tap the days of your period on a calendar. periods.day estimates your cycle phases, fertile window and next period. You can then share the result with someone you trust, like a partner, a friend or a doctor, as a simple link.

## Why it exists

Cycle data is some of the most personal health data there is. Yet most period apps ask you to create an account, store your history on their servers, and share it with analytics and advertising partners.

periods.day is for anyone who wants to understand a menstrual cycle, their own or that of someone they care about, without giving that data away.

## How it protects your privacy

- **No account.** There is nothing to sign up for.
- **No data stored.** periods.day has no database and no backend. Nothing is kept on the server, nor in your browser's storage.
- **No cookies, analytics or trackers.** The site doesn't measure who you are or what you do.
- **Your data lives in the link.** Your period days and settings are encoded in the part of the address after the `#`. Browsers never send that part to the server, so your dates are only read by your own device.
- **Sharing is your choice.** Send the link to whoever you want. Each link is a snapshot: the people you send it to can't change your entries.

Because the link holds your data, anyone who has it can see your cycle. Treat it like a private note. Bookmark it to come back later.

## What it can do

- **Estimate your cycle.** It predicts your cycle phases, ovulation and next period from the days you log. The more periods you add, the more personal the estimates become.
- **Show fertility day by day.** A fertility estimate for each day of the cycle, based on published research.
- **Adjust the numbers.** You can set your own cycle length, period length and ovulation day.
- **Plan ahead.** Mark future periods, or check whether your period may fall on a holiday.
- **Set reminders.** Add the next period or fertile window to Google Calendar or any calendar app.
- **Answer specific questions.** Pages for pregnancy risk after unprotected sex, the pull-out method, understanding a partner's cycle, and more.
- **Use it in 17 languages.** English, French, German, Russian, Korean, Polish, Chinese, Japanese, Italian, Dutch, Ukrainian, Swahili, Arabic, Hindi, Tamil, Portuguese and Indonesian.

## Where the numbers come from

Estimates are based on published research, cited in the site's FAQ:

- The ovulation day comes from [Soumpasis, Grace & Johnson (2020)](https://academic.oup.com/hropen/article/2020/2/hoaa011/5820371), a study of real-life cycles.
- The fertility estimate for each day uses the pregnancy data of [Li, Wilcox & Dunson (2015)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4374046/).
- Health guidance links to the [NHS](https://www.nhs.uk/) and [ACOG](https://www.acog.org/).

**periods.day gives estimates, not medical advice.** It is not a form of contraception and cannot tell you which days are "safe". Cycles vary, and pregnancy can happen outside a predicted fertile window. If you have a health concern, talk to a doctor.

## Why open source

A privacy promise is easier to trust when you can check it. All the code that runs periods.day is here, so anyone can see that the site stores nothing and sends nothing.

Corrections, translation fixes and ideas are welcome. Please open an issue or a pull request.

## Run it yourself

periods.day is a static website built with React and Vite. It needs [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/):

```bash
pnpm install
pnpm dev
```

`pnpm build` creates the full static site, with a page for every language, in `dist/`. `pnpm test` runs the tests.

The site is hosted on GitHub Pages. Every push to `main` is tested, built and published by the workflow in `.github/workflows/deploy.yml`.
