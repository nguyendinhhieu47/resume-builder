import type { Article } from './article-types.ts';

/** English article bodies, also served to locales without their own translation. */
export const ARTICLES_EN: Article[] = [
  {
    slug: 'resume-structure',
    category: 'basics',
    publishedAt: '2026-12-19',
    readMinutes: 6,
    title: 'Resume structure: which sections to include and in what order',
    excerpt:
      'Recruiters skim a resume in seconds. A familiar structure lets them find what they are looking for exactly where they expect it.',
    content: `
      <p class="lead">A strong resume does not need an inventive layout. Readers expect a certain order, and the closer your resume follows it, the less effort it takes them to see your strengths.</p>

      <h3>Sections to include</h3>
      <ul>
        <li><strong>Header:</strong> your name, the role you are targeting, email, phone, city, and one professional link such as LinkedIn or a portfolio.</li>
        <li><strong>Summary:</strong> two to four sentences on who you are, what you are good at, and what role you want.</li>
        <li><strong>Work experience:</strong> most recent job first. Each role lists company, title, dates, and three to five bullet points about results.</li>
        <li><strong>Education:</strong> school, degree, graduation year. Add your GPA only when it helps.</li>
        <li><strong>Skills:</strong> grouped by type (expertise, tools, languages) rather than one long line.</li>
        <li><strong>Extra sections when relevant:</strong> projects, certifications, awards, volunteering, languages.</li>
      </ul>

      <h3>The order depends on your career stage</h3>
      <p>The rule of thumb: lead with whatever is most convincing.</p>
      <ul>
        <li><strong>A few years of experience:</strong> Summary, Experience, Skills, Education.</li>
        <li><strong>Students and recent graduates:</strong> Summary, Education, Projects, Activities, Skills. Projects and activities stand in for work experience.</li>
        <li><strong>Career changers:</strong> move skills and projects related to the new field above your previous experience.</li>
      </ul>

      <div class="schematic-callout">
        <div class="schematic-callout__label">TIP IN EZCV</div>
        In the editor you can drag sections into a new order and hide the ones you do not need yet without losing what you typed.
      </div>

      <h3>How long should it be?</h3>
      <p>For most people with less than about seven years of experience, one page is enough and the easiest to read. Two pages make sense when you have several roles that relate directly to the job. Do not stretch a resume with larger fonts or margins, and do not squeeze it onto one page with tiny text.</p>

      <h3>What to leave out</h3>
      <ul>
        <li>A "Resume" or "Curriculum Vitae" heading: your name is the heading.</li>
        <li>"References available upon request": everyone already assumes it.</li>
        <li>Very old or unrelated jobs, unless they fill a large gap.</li>
        <li>Long paragraphs: readers skim bullet points, not blocks of text.</li>
      </ul>

      <h3>A quick check before you send it</h3>
      <p>Look at your resume for about ten seconds, then ask: does the reader already know what you do, at what level, and what your most notable achievement is? If not, move that information into the header and the summary.</p>
    `,
  },
  {
    slug: 'ats-friendly-resume',
    category: 'ats',
    publishedAt: '2026-12-17',
    readMinutes: 7,
    title: 'What is an ATS-friendly resume? 7 rules so the system reads yours correctly',
    excerpt:
      'An ATS rarely "rejects" you on its own. The real risk is that your resume is parsed wrongly, so you never show up when a recruiter searches.',
    content: `
      <p class="lead">An ATS (Applicant Tracking System) is the software companies use to receive and manage applications. Many of them split a resume into fields such as name, experience and skills so recruiters can filter and search. "ATS-friendly" means your resume is split correctly.</p>

      <h3>What an ATS actually does</h3>
      <p>A popular belief says the ATS automatically throws out most resumes. In practice a person usually still makes the decision. What the ATS affects is whether your resume can be found and displayed properly. A beautiful resume that is read as scrambled text is unlikely to make the list a recruiter opens.</p>

      <h3>1. Use a single-column layout</h3>
      <p>Two-column layouts can make a parser merge the left and right columns into the same line. A single column keeps the reading order top to bottom.</p>

      <h3>2. Use familiar section headings</h3>
      <p>Write "Work Experience", "Education" and "Skills" rather than creative names like "My Journey". Systems recognise sections by their common headings.</p>

      <h3>3. Do not hide information in tables, text boxes or images</h3>
      <p>Text inside an image cannot be read. Tables and text boxes are sometimes skipped or read out of order. Contact details placed in a Word header or footer can be missed as well.</p>

      <h3>4. Export a PDF with real text</h3>
      <p>Try selecting the text in your PDF. If you can highlight individual words, a parser can read them too. If it is a scan or a photo, export it again. When the posting asks for DOCX, send DOCX.</p>

      <h3>5. Keep dates consistent</h3>
      <p>Pick one format, such as <code>03/2022 – 08/2024</code>, and use it everywhere. Mixed formats make it easy for a system to miscount your years of experience.</p>

      <h3>6. Use the posting's own terms</h3>
      <p>If the posting says "Project Management", do not only write "coordinated work". For acronyms, write both forms once, for example "Search Engine Optimization (SEO)", because a recruiter may search for either.</p>

      <h3>7. Keep fonts and formatting simple</h3>
      <p>Use a common font, a body size of about 10 to 11, and standard bullets. Decorative symbols and icons that replace words (a phone icon instead of a phone number) can be read as stray characters.</p>

      <div class="schematic-callout">
        <div class="schematic-callout__label">CHECK IT IN EZCV</div>
        EzCV templates export PDFs with a real text layer. Open the <strong>Check</strong> tab in the editor to see how your resume scores and what to fix before you apply.
      </div>

      <h3>In short</h3>
      <p>An ATS-friendly resume does not have to be plain or ugly. It only needs a clear structure so both software and people read what you meant to say.</p>
    `,
  },
  {
    slug: 'xyz-bullet-points',
    category: 'writing',
    publishedAt: '2026-12-15',
    readMinutes: 7,
    title: 'Writing experience bullet points with the XYZ formula',
    excerpt:
      '"Responsible for managing the company page" says nothing about how well you did it. The XYZ formula turns duties into measurable achievements.',
    content: `
      <p class="lead">Most resumes describe duties: what you were asked to do. Recruiters want results: what you achieved and what difference it made. The XYZ formula helps you write the second kind.</p>

      <h3>The formula</h3>
      <p><strong>Accomplished [X], as measured by [Y], by doing [Z].</strong></p>
      <ul>
        <li><strong>X</strong> is the result or achievement.</li>
        <li><strong>Y</strong> is the number or evidence that shows how big the result was.</li>
        <li><strong>Z</strong> is the specific thing you did to get there.</li>
      </ul>
      <p>The order inside the sentence can change. What matters is that all three parts are there.</p>

      <h3>Before and after</h3>
      <div class="schematic-callout">
        <div class="schematic-callout__label">MARKETING</div>
        <p><strong>Before:</strong> Responsible for managing the company's social media page.</p>
        <p><strong>After:</strong> Raised average engagement per post by 45% in six months by building a weekly content calendar and testing three short-video formats.</p>
      </div>
      <div class="schematic-callout">
        <div class="schematic-callout__label">SALES</div>
        <p><strong>Before:</strong> Found and looked after business clients.</p>
        <p><strong>After:</strong> Signed 18 new business clients, reaching 120% of the 2025 sales target, by building an industry-based target list and a 48-hour follow-up routine.</p>
      </div>
      <div class="schematic-callout">
        <div class="schematic-callout__label">ACCOUNTING</div>
        <p><strong>Before:</strong> Prepared monthly financial reports.</p>
        <p><strong>After:</strong> Cut month-end close from 8 to 5 working days by standardising reconciliation templates and automating the receivables spreadsheet.</p>
      </div>

      <h3>When you have no numbers</h3>
      <p>Not every job has a sales figure. You can still measure:</p>
      <ul>
        <li><strong>Scale:</strong> how many people, clients, projects or how much budget you handled.</li>
        <li><strong>Frequency:</strong> how many reports per week, events per quarter.</li>
        <li><strong>Time:</strong> how much faster, how far ahead of the deadline.</li>
        <li><strong>Quality:</strong> fewer errors, an award, extra responsibility you were given.</li>
      </ul>
      <p>Only use numbers you can explain in an interview. An honest estimate beats an impressive figure with nothing behind it.</p>

      <h3>Writing tips</h3>
      <ul>
        <li>Start with a strong verb: increased, reduced, built, launched, led, negotiated.</li>
        <li>Avoid "responsible for", "participated in" and "helped with" when you can state the result.</li>
        <li>Three to five bullets per role, with the strongest achievement first.</li>
        <li>Keep each bullet to one or two lines.</li>
      </ul>

      <div class="schematic-callout">
        <div class="schematic-callout__label">IN EZCV</div>
        EzCV's ATS checker grades each bullet: does it open with an action verb, and does it include a measurable figure? You can also ask the AI to suggest an XYZ rewrite, then edit it until it is true to your experience.
      </div>
    `,
  },
  {
    slug: 'resume-summary',
    category: 'writing',
    publishedAt: '2026-12-12',
    readMinutes: 5,
    title: 'A three-sentence resume summary that makes recruiters read on',
    excerpt:
      'The summary is the first paragraph a reader sees. "Dynamic, hard-working, eager to learn" tells them nothing. Here is how to write one that is specific and credible.',
    content: `
      <p class="lead">The summary is the short introduction at the top of your resume. It answers three questions: who you are, where you are strong, and what you are looking for.</p>

      <h3>A three-sentence structure</h3>
      <ol>
        <li><strong>Who you are:</strong> job title, years of experience, area of expertise.</li>
        <li><strong>Evidence:</strong> one or two standout achievements, with numbers when possible.</li>
        <li><strong>Direction:</strong> the kind of role you want or the value you will bring.</li>
      </ol>

      <h3>Examples for different situations</h3>
      <div class="schematic-callout">
        <div class="schematic-callout__label">EXPERIENCED</div>
        Recruiter with five years of hiring for technical roles at technology companies. Built an interview process that cut average time-to-hire from 45 to 30 days. Looking to lead talent acquisition at a growing business.
      </div>
      <div class="schematic-callout">
        <div class="schematic-callout__label">CAREER CHANGE</div>
        English teacher of four years moving into learning experience design. Designed three online courses taken by more than 600 learners and completed a UX design certificate. Keen to build training content for product teams.
      </div>
      <div class="schematic-callout">
        <div class="schematic-callout__label">RECENT GRADUATE</div>
        Finance graduate with honours. Led a retail data analysis project that took second place in a university competition; confident with Excel and Power BI. Seeking a financial analyst role in a data-driven team.
      </div>

      <h3>Common mistakes</h3>
      <ul>
        <li><strong>Adjectives without evidence:</strong> "dynamic", "passionate", "responsible". Let achievements speak instead.</li>
        <li><strong>Writing about what you want to receive:</strong> "seeking an environment to learn". Say what you can contribute.</li>
        <li><strong>Too long:</strong> beyond four sentences, readers skip it.</li>
        <li><strong>One version for every job:</strong> adjust the title and achievements for each application.</li>
      </ul>

      <h3>Summary or objective?</h3>
      <p>An objective only states what you want. A summary states what you have done and where you are heading. For most candidates the summary works better. Students without achievements yet can write an objective, but should still include one concrete strength.</p>

      <div class="schematic-callout">
        <div class="schematic-callout__label">TIP</div>
        Write the summary last, once your experience section is done. Then you only need to pick the strongest achievement and bring it to the top.
      </div>
    `,
  },
  {
    slug: 'tailor-resume-to-job-description',
    category: 'ats',
    publishedAt: '2026-12-09',
    readMinutes: 6,
    title: 'Tailoring your resume to each job posting without keyword stuffing',
    excerpt:
      'One resume for every role rarely stands out. Fifteen minutes of comparing it with the job posting brings it much closer to what the employer asked for.',
    content: `
      <p class="lead">Recruiters look for someone who fits a specific role. Tailoring your resume to a job description is not rewriting it from scratch; it is moving the relevant experience to the front and naming it in the employer's language.</p>

      <h3>Step 1: Read the posting and mark it up</h3>
      <p>Split the requirements into two groups:</p>
      <ul>
        <li><strong>Must-have:</strong> anything in the "Requirements" list, mentioned several times, or part of the job title.</li>
        <li><strong>Nice-to-have:</strong> anything marked "a plus" or "preferred".</li>
      </ul>

      <h3>Step 2: Compare it with your resume</h3>
      <p>For each must-have, find evidence in your resume. There are three possibilities: it is there and clear; it is there but in different words; or it is missing. The second case is where editing pays off most.</p>

      <h3>Step 3: Edit the places with the most impact</h3>
      <ul>
        <li><strong>Target title in the header:</strong> use the posting's job title if it honestly describes you.</li>
        <li><strong>Summary:</strong> mention one or two strengths that match the must-haves.</li>
        <li><strong>Bullet order:</strong> move the most relevant achievement to the top of each role.</li>
        <li><strong>Skills section:</strong> use the exact tool names and terms from the posting.</li>
      </ul>

      <h3>The line between tailoring and stuffing</h3>
      <p>Each keyword should appear in a sentence with context, such as an achievement that used that skill. Repeating a word many times, hiding white text, or listing skills you do not have all backfire: a reader notices immediately, and interview questions go straight to those spots.</p>

      <div class="schematic-callout">
        <div class="schematic-callout__label">RULE</div>
        Only add what you are ready to explain with a concrete example in an interview.
      </div>

      <h3>Step 4: Save it as its own version</h3>
      <p>Keep one complete master resume, then make a copy for each group of roles. Name files clearly, for example <code>JaneDoe_MarketingSpecialist.pdf</code>, and keep track of which version went to which company.</p>

      <div class="schematic-callout">
        <div class="schematic-callout__label">IN EZCV</div>
        Paste the job posting under "Compare with JD" in the "Check" panel to see which keywords you already cover and which are missing. Use "Duplicate" to make a version for each role, and attach the resume you sent to the application on the "Applications" page.
      </div>
    `,
  },
  {
    slug: 'resume-photo-and-personal-details',
    category: 'basics',
    publishedAt: '2026-12-05',
    readMinutes: 5,
    title: 'Photo, date of birth, address: which personal details belong on a resume?',
    excerpt:
      'The answer depends on the market you apply to. A photo that is expected in one country can work against you in another.',
    content: `
      <p class="lead">Personal details are where resume habits differ most between countries. Decide based on where you are applying, not on how resumes are written where you grew up.</p>

      <h3>Always include</h3>
      <ul>
        <li><strong>Your name</strong> and <strong>target job title</strong>.</li>
        <li><strong>A professional email address:</strong> ideally based on your name, not a nickname.</li>
        <li><strong>A phone number</strong> with the country code when applying abroad.</li>
        <li><strong>The city you live in:</strong> no street address needed.</li>
        <li><strong>One professional link:</strong> LinkedIn, a portfolio, or GitHub if it relates to the job.</li>
      </ul>

      <h3>Photos depend on the market</h3>
      <ul>
        <li><strong>Vietnam:</strong> many employers are used to resumes with a photo, but it is not required. If you use one, choose a clear head-and-shoulders portrait with a plain background and neat clothing.</li>
        <li><strong>Japan, South Korea:</strong> traditional application forms usually include a photo box, so a photo is often expected.</li>
        <li><strong>United States, United Kingdom, Canada, Australia:</strong> the usual advice is to leave the photo out. Many companies avoid resumes with photos to limit bias in hiring.</li>
        <li><strong>Europe:</strong> it varies by country. Some, like Germany, are still used to photos, but the overall trend is moving away from them.</li>
      </ul>
      <p>When in doubt, look at resumes of people doing that job in that market, or read the instructions in the job posting.</p>

      <h3>Date of birth, gender, marital status</h3>
      <p>In the US, the UK and much of Europe, the advice is to leave these out because they are unrelated to your ability and can lead to discrimination. In Vietnam and some other Asian countries a few employers still ask, but fewer resumes include them. If they are not requested, you do not need them.</p>

      <h3>Never include</h3>
      <ul>
        <li>National ID numbers, passport numbers, bank account details.</li>
        <li>Your full home address.</li>
        <li>Your current salary, unless explicitly asked.</li>
        <li>Links to personal social media that has nothing to do with work.</li>
      </ul>

      <div class="schematic-callout">
        <div class="schematic-callout__label">IN EZCV</div>
        A photo is optional on every template and is cropped to a square right in your browser. You can hide the photo for applications to US or European companies without losing the image you uploaded.
      </div>
    `,
  },
];
