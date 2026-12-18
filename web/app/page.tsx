const REPO = "https://github.com/mr-mods-yg/hyperpg";
const WIN_DOWNLOAD = `${REPO}/releases/latest/download/hyperpg-windows-amd64-setup.exe`;
const LINUX_DOWNLOAD = `${REPO}/releases/latest/download/hyperpg-linux-amd64.tar.gz`;
const RELEASES = `${REPO}/releases`;

function Logo() {
  return (
    <a className="brand" href="#top" aria-label="HyperPG home">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#1A231C" stroke="#A3E35F" strokeOpacity="0.35" strokeWidth="2" />
        <g fill="none" stroke="#A3E35F" strokeWidth="3.5">
          <ellipse cx="32" cy="18" rx="17" ry="7" />
          <path d="M15 18v28c0 3.9 7.6 7 17 7s17-3.1 17-7V18" />
          <path d="M15 32c0 3.9 7.6 7 17 7s17-3.1 17-7" />
        </g>
      </svg>
      <span>
        Hyper<strong>PG</strong>
      </span>
    </a>
  );
}

function WindowsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 5.5 10.5 4.4v7H3v-5.9ZM12.5 4.1 21 3v8.4h-8.5V4.1ZM3 13.4h7.5v7L3 19.3v-5.9Zm9.5 0H21v7.9l-8.5-1.2v-6.8Z" />
    </svg>
  );
}

function LinuxIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="m7 9 3 3-3 3M12 15h5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ---------------------------------- visuals --------------------------------- */

const sampleRows = [
  ["1", "Ava Thompson", "ava@acme.com", "active", "2026-11-02"],
  ["2", "Liam Carter", "liam@acme.com", "active", "2026-11-05"],
  ["3", "Maya Patel", "maya@acme.com", "invited", "2026-11-09"],
  ["4", "Noah Kim", "noah@acme.com", "suspended", "2026-11-14"],
  ["5", "Sofia Reyes", "sofia@acme.com", "active", "2026-11-21"],
];

function VisualGrid() {
  return (
    <div className="mini-window" role="img" aria-label="Preview of editing a customers table in HyperPG">
      <div className="mini-changebar">
        <span>1 unsaved row change</span>
        <span className="mini-change-actions">
          <span className="mini-chip">Discard changes</span>
          <span className="mini-chip is-primary">Save changes</span>
        </span>
      </div>
      <div className="mini-grid-wrap">
        <table className="mini-table">
          <thead>
            <tr>
              <th>#</th>
              <th>id</th>
              <th>name</th>
              <th>email</th>
              <th>status</th>
            </tr>
          </thead>
          <tbody>
            {sampleRows.map((row, i) => (
              <tr key={row[0]} className={i === 1 ? "is-edited" : ""}>
                <td className="rownum">{i + 1}</td>
                <td>{row[0]}</td>
                <td>{row[1]}</td>
                <td>{row[2]}</td>
                <td className={i === 1 ? "is-active-cell" : ""}>{row[3]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function VisualSql() {
  return (
    <div className="mini-window" role="img" aria-label="Preview of running a SQL query in HyperPG">
      <div className="mini-tabs">
        <span className="mini-tab is-active">active-customers.sql</span>
        <span className="mini-tab">report.sql</span>
      </div>
      <pre className="code-block">
        <code>
          <span className="tok-com">{"-- who signed up this month?"}</span>
          {"\n"}
          <span className="tok-kw">SELECT</span> id, name, created_at{"\n"}
          <span className="tok-kw">FROM</span> customers{"\n"}
          <span className="tok-kw">WHERE</span> created_at &gt;= <span className="tok-str">{"'2026-11-01'"}</span>
          {"\n"}
          <span className="tok-kw">ORDER BY</span> created_at <span className="tok-kw">DESC</span>;
        </code>
      </pre>
      <div className="mini-result">
        <span>
          <span className="tok-kw">SELECT</span> · 248 rows · 12 ms
        </span>
        <span className="mini-chip">Copy CSV</span>
      </div>
    </div>
  );
}

function VisualRefresh() {
  return (
    <div className="mini-window" role="img" aria-label="Preview of a table refreshing with the old rows darkened">
      <div className="mini-filterbar">
        <span className="mini-chip is-filter">name contains “ava” ×</span>
        <span className="mini-chip">+ Add row</span>
      </div>
      <div className="mini-grid-wrap is-dimmed">
        <table className="mini-table">
          <thead>
            <tr>
              <th>#</th>
              <th>id</th>
              <th>name</th>
              <th>email</th>
              <th>status</th>
            </tr>
          </thead>
          <tbody>
            {sampleRows.map((row, i) => (
              <tr key={row[0]}>
                <td className="rownum">{i + 1}</td>
                <td>{row[0]}</td>
                <td>{row[1]}</td>
                <td>{row[2]}</td>
                <td>{row[3]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mini-refresh">
          <div className="mini-refresh-box">
            <span>Refreshing rows…</span>
            <span className="mini-refresh-bar" aria-hidden="true">
              <span />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function VisualExport() {
  return (
    <div className="mini-window" role="img" aria-label="Preview of exporting table data from HyperPG">
      <div className="export-list">
        <div className="export-row">
          <span>
            <span className="file-chip">CSV</span> customers — selected rows
          </span>
          <span className="export-size">24 KB</span>
        </div>
        <div className="export-row">
          <span>
            <span className="file-chip">JSON</span> orders — all matching filters
          </span>
          <span className="export-size">1.2 MB</span>
        </div>
        <div className="export-row">
          <span>
            <span className="file-chip is-xlsx">XLSX</span> appdb — one sheet per table
          </span>
          <span className="export-size">8.4 MB</span>
        </div>
        <div className="export-row">
          <span>
            <span className="file-chip">SQL</span> products — insert statements
          </span>
          <span className="export-size">96 KB</span>
        </div>
      </div>
      <div className="mini-result">
        <span>Exported from one consistent snapshot</span>
        <span className="mini-chip is-primary">Export</span>
      </div>
    </div>
  );
}

function MossHeroArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <svg viewBox="0 0 1200 520" preserveAspectRatio="xMidYMid slice">
        <defs>
          <pattern id="moss-dots-primary" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="11" cy="11" r="2.6" fill="#A3E35F" fillOpacity="0.24" />
          </pattern>
          <pattern id="moss-dots-accent" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="11" cy="11" r="2" fill="#F2D366" fillOpacity="0.28" />
          </pattern>
          <linearGradient id="moss-wave-mask" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.9" />
            <stop offset="55%" stopColor="#fff" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0.15" />
          </linearGradient>
        </defs>

        {/* Sweeping halftone wave inspired by Moss */}
        <path
          d="M-60,360 C180,210 340,460 590,330 C830,205 990,410 1260,240 L1260,520 L-60,520 Z"
          fill="url(#moss-dots-primary)"
          opacity="0.7"
        />
        <path
          d="M-60,415 C210,275 380,485 620,365 C860,245 1030,435 1260,295 L1260,520 L-60,520 Z"
          fill="url(#moss-dots-accent)"
          opacity="0.55"
        />

        {/* Pixel starbursts & ambient particles */}
        <g fill="#F2D366" fillOpacity="0.7">
          {/* Starburst top-left */}
          <rect x="136" y="76" width="4" height="4" rx="1" />
          <rect x="136" y="64" width="4" height="4" rx="1" />
          <rect x="136" y="88" width="4" height="4" rx="1" />
          <rect x="124" y="76" width="4" height="4" rx="1" />
          <rect x="148" y="76" width="4" height="4" rx="1" />

          {/* Starburst top-right */}
          <rect x="1030" y="96" width="5" height="5" rx="1" />
          <rect x="1030" y="82" width="5" height="5" rx="1" />
          <rect x="1030" y="110" width="5" height="5" rx="1" />
          <rect x="1016" y="96" width="5" height="5" rx="1" />
          <rect x="1044" y="96" width="5" height="5" rx="1" />

          {/* Starburst mid-left */}
          <rect x="216" y="218" width="3.5" height="3.5" rx="1" />
          <rect x="216" y="208" width="3.5" height="3.5" rx="1" />
          <rect x="216" y="228" width="3.5" height="3.5" rx="1" />
          <rect x="206" y="218" width="3.5" height="3.5" rx="1" />
          <rect x="226" y="218" width="3.5" height="3.5" rx="1" />

          {/* Scattered ambient dots */}
          <circle cx="290" cy="68" r="2.5" />
          <circle cx="910" cy="62" r="2.5" />
          <circle cx="975" cy="188" r="2" />
          <circle cx="108" cy="160" r="2" />
          <circle cx="835" cy="142" r="2" />
        </g>
      </svg>
    </div>
  );
}

/* ------------------------------------ page ----------------------------------- */

const faqs = [
  {
    q: "Is HyperPG free?",
    a: "Yes. HyperPG is free and open source for Windows and Linux. Download the current-user installer or portable archive from the releases page — there is no account, license key, or trial limit.",
  },
  {
    q: "How do I connect to my database?",
    a: "Paste a standard PostgreSQL connection URL (postgres://…). That database is browsed by default; tick “Show all databases” when adding a connection to list every database the server account can access. Connection URLs are encrypted with AES-GCM — the key lives in your OS credential store — and stored locally in SQLite on your machine.",
  },
  {
    q: "How are table edits saved?",
    a: "Edits are staged as a draft first: change cells, add or delete rows, undo and redo freely. Save applies the whole draft in a single transaction. If another session changed a row underneath you, row-identity checks roll the save back with a clear message instead of overwriting their work. Navigating away or closing the window asks how to handle unsaved drafts.",
  },
  {
    q: "What can I do with the SQL editor?",
    a: "Write and run scripts with highlighting, schema autocomplete, and formatting; run the statement at your cursor, a selection, or the whole script (Ctrl+Enter / Ctrl+Shift+Enter); cancel a running query with Esc. Results are shown per statement — including which statements ran, failed, or were rolled back — and every run is kept in a searchable history.",
  },
  {
    q: "What exports are supported?",
    a: "Copy a cell or a selection as CSV, export loaded or selected rows, or stream every row matching your filters to a CSV, JSON, or SQL file. You can also export an entire database to an Excel workbook — one sheet per table from a single consistent, read-only snapshot, with progress and cancel.",
  },
  {
    q: "How do updates work?",
    a: "HyperPG checks for updates at launch and verifies downloads against GitHub's SHA-256 digest before installing. Choose the Stable channel for releases or Nightly for prereleases in Settings. On Windows, updates open the setup wizard; on Linux, keep the app in a folder your account can write to so it can restart into the new version.",
  },
  {
    q: "What does the Linux build require?",
    a: "Linux x64: extract the .tar.gz and run `hyperpg`. GTK 4 and WebKitGTK 6.0 are required at runtime. Windows builds are a 64-bit installer for Windows 10/11 that sets up Start Menu and desktop shortcuts and uninstalls from Windows Settings.",
  },
];

export default function Home() {
  const year = new Date().getFullYear();

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Logo />
          <nav className="site-nav" aria-label="Primary">
            <a href="#features">Features</a>
            <a href="#download">Download</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="header-actions">
            <a className="btn btn-ghost" href={REPO} target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a className="btn btn-primary" href="https://github.com/sponsors/mr-mods-yg" target="_blank" rel="noreferrer">
              Sponsor
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="hero">
          <MossHeroArt />
          <div className="container">
            <div className="hero-badge">
              <span className="hero-badge-dot" aria-hidden="true" />
              Open-source · Windows &amp; Linux
            </div>
            <h1>
              PostgreSQL, made <em>effortless</em> to browse and edit.
            </h1>
            <p className="hero-sub">
              HyperPG is a lightweight desktop client for exploring schemas, tables and rows — with staged,
              transactional editing, a real SQL editor, server-side filtering, and exports to CSV, JSON, SQL
              and Excel. Paste a connection URL and you're in.
            </p>
            <div className="hero-ctas">
              <a className="btn btn-primary btn-lg" href={WIN_DOWNLOAD}>
                <WindowsIcon /> Download for Windows
              </a>
              <a className="btn btn-secondary btn-lg" href={LINUX_DOWNLOAD}>
                <LinuxIcon /> Download for Linux
              </a>
            </div>
            <p className="hero-note">No account. No cloud. Your connections stay encrypted on your machine.</p>
          </div>
        </section>

        {/* Alternating features */}
        <section id="features" className="section section-features">
          <div className="container">
            <div className="section-head">
              <h2>Everything you need to work with Postgres, nothing you don't</h2>
              <p className="section-sub">
                A focused desktop app — not a bloated suite. Every feature is built around one idea: let you look
                at your data and change it safely, fast.
              </p>
            </div>

            <div className="alt-row">
              <div className="alt-copy">
                <h3>Edit tables visually, safely</h3>
                <p>
                  Most tools write cell-by-cell as you type. HyperPG stages everything as a draft you can shape
                  freely — then applies it all at once, or not at all.
                </p>
                <ul className="check-list">
                  <li>Click a cell and type; undo and redo with Ctrl+Z / Ctrl+Shift+Z</li>
                  <li>Save applies the whole draft in a single transaction</li>
                  <li>If another session changed a row, the save rolls back with a clear message — never a silent overwrite</li>
                  <li>Navigation and window close ask how to handle unsaved drafts</li>
                </ul>
              </div>
              <div className="alt-visual">
                <VisualGrid />
              </div>
            </div>

            <div className="alt-row is-flipped">
              <div className="alt-copy">
                <h3>A SQL editor that keeps up</h3>
                <p>
                  A proper editor for the queries behind the data — write, run a piece, and see exactly what
                  happened, statement by statement.
                </p>
                <ul className="check-list">
                  <li>Highlighting, schema autocomplete, and one-click formatting</li>
                  <li>Run the statement at your cursor, a selection, or the whole script</li>
                  <li>Cancel long queries with Esc; failures show what ran and what rolled back</li>
                  <li>Save, open and rename scripts; drafts and tabs are restored after a restart</li>
                </ul>
              </div>
              <div className="alt-visual">
                <VisualSql />
              </div>
            </div>

            <div className="alt-row">
              <div className="alt-copy">
                <h3>Refresh and filter without losing your place</h3>
                <p>
                  Filtering and sorting happen in PostgreSQL itself, and refreshing keeps you oriented: old rows
                  stay on screen, darkened under a centred progress indicator, until the fresh page arrives.
                </p>
                <ul className="check-list">
                  <li>Server-side filter conditions and clickable column sorts across the whole table</li>
                  <li>F5 refresh with rows visible-but-dimmed — and an automatic step back to a valid page if another session changed the row count</li>
                  <li>Search only the loaded page when you just need to scan what's on screen</li>
                  <li>Inspect keys, indexes and constraints, and generate SQL from the Structure view</li>
                </ul>
              </div>
              <div className="alt-visual">
                <VisualRefresh />
              </div>
            </div>

            <div className="alt-row is-flipped">
              <div className="alt-copy">
                <h3>Export anywhere</h3>
                <p>
                  From a single copied cell to a whole-database workbook — whatever shape your work needs, the
                  data leaves cleanly, with exact values preserved.
                </p>
                <ul className="check-list">
                  <li>Copy one cell's raw value, or a multi-cell selection as CSV (with or without headers)</li>
                  <li>Stream every row matching your filters to CSV, JSON or SQL files</li>
                  <li>Export a database to Excel: one sheet per table, typed values, one consistent snapshot</li>
                  <li>SQL exports keep identity values and skip computed columns</li>
                </ul>
              </div>
              <div className="alt-visual">
                <VisualExport />
              </div>
            </div>
          </div>
        </section>

        {/* Download */}
        <section id="download" className="section section-alt">
          <div className="container">
            <div className="section-head">
              <h2>Get HyperPG for your platform</h2>
              <p className="section-sub">
                Latest stable release, with in-app updates on both the Stable and Nightly channels. The Windows
                installer sets up shortcuts and uninstalls cleanly from Windows Settings.
              </p>
            </div>
            <div className="download-grid">
              <article className="download-card">
                <span className="download-icon">
                  <WindowsIcon />
                </span>
                <h3>Windows</h3>
                <p>
                  Setup installer for the current user, with Start Menu and desktop shortcuts. Later updates open
                  the setup wizard right from the app.
                </p>
                <a className="btn btn-primary btn-lg btn-block" href={WIN_DOWNLOAD}>
                  Download setup .exe
                </a>
                <p className="download-meta">Windows 10/11 · 64-bit</p>
              </article>
              <article className="download-card">
                <span className="download-icon">
                  <LinuxIcon />
                </span>
                <h3>Linux</h3>
                <p>
                  Extract the archive and run <code>hyperpg</code>. Keep it in a folder your account can write to so
                  in-app updates can restart it. Requires GTK 4 and WebKitGTK 6.0 at runtime.
                </p>
                <a className="btn btn-secondary btn-lg btn-block" href={LINUX_DOWNLOAD}>
                  Download .tar.gz
                </a>
                <p className="download-meta">Linux x64 · GTK 4 · WebKitGTK 6.0</p>
              </article>
            </div>
            <p className="download-alt">
              Prefer the bleeding edge?{" "}
              <a href={RELEASES} target="_blank" rel="noreferrer">
                Browse all releases
              </a>{" "}
              — including nightly prereleases you can follow from Settings&nbsp;→&nbsp;Nightly inside the app.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="section">
          <div className="container">
            <div className="section-head">
              <h2>Questions, answered</h2>
            </div>
            <div className="faq-list">
              {faqs.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p className="faq-body">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <Logo />
          <p>HyperPG — a lightweight, safe PostgreSQL desktop client.</p>
          <nav aria-label="Footer">
            <a href="#features">Features</a>
            <a href="#download">Download</a>
            <a href="#faq">FAQ</a>
            <a href={REPO} target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href={RELEASES} target="_blank" rel="noreferrer">
              Releases
            </a>
          </nav>
          <p className="footer-copy">© {year} HyperPG contributors. Free and open source.</p>
        </div>
      </footer>
    </>
  );
}
