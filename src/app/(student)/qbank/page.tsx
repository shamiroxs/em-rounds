import Link from "next/link";
import { ListChecks } from "lucide-react";
import { requireUser } from "@/lib/auth";
import {
  MIN_ATTEMPTS_FOR_FEEDBACK,
  accuracy,
  groupBySubject,
  strengthOf,
  type Overview,
  type TopicStat,
} from "@/lib/qbank";
import { AccuracyBar, StatCard } from "@/components/qbank/ui";

const STRENGTH_LABEL = {
  "too-few": "Not enough data",
  strong: "Strong",
  developing: "Developing",
  weak: "Needs work",
} as const;

// Percentage of available questions attempted at least once (never above 100).
const progressPct = (answered: number, available: number): number | null =>
  available > 0 ? Math.min(100, Math.round((answered / available) * 100)) : null;

export default async function QBankPage() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("qbank_overview");

  if (error || !data) {
    return (
      <div className="empty-state" role="alert">
        <h1 className="section-title">Question Bank</h1>
        <p>We couldn&apos;t load the question bank. Please refresh the page.</p>
      </div>
    );
  }
  const o = data as Overview;

  if (o.available_questions === 0 && o.total_attempts === 0) {
    return (
      <div className="empty-state">
        <ListChecks size={32} aria-hidden />
        <h1 className="section-title">No practice questions yet</h1>
        <p>
          Questions appear here once the courses you have access to include published practice
          questions.
        </p>
        <Link href="/learn" className="primary-button">Go to Learn</Link>
      </div>
    );
  }

  //const overallAccuracy = accuracy(o.correct_attempts, o.total_attempts);
  const overallProgress = progressPct(o.unique_questions_answered, o.available_questions);
  const topics = o.topics.filter((t) => t.available > 0 || t.attempts > 0);
  const rated = topics.map((t) => ({ t, s: strengthOf(t.attempts, t.correct_attempts) }));
  const byAccuracy = (a: TopicStat, b: TopicStat) =>
    (accuracy(a.correct_attempts, a.attempts) ?? 0) - (accuracy(b.correct_attempts, b.attempts) ?? 0);
  const weak = rated.filter((x) => x.s === "weak").map((x) => x.t).sort(byAccuracy).slice(0, 3);
  const strong = rated.filter((x) => x.s === "strong").map((x) => x.t).sort((a, b) => byAccuracy(b, a)).slice(0, 3);
  const groups = groupBySubject(topics);

  return (
    <div className="qb-wrap">
      <div>
        <h1 className="page-title">Question Bank</h1>
      </div>

      <div className="qb-quick">
        <Link href="/qbank/browse" className="primary-button">Practise questions</Link>
        {/**
        <Link href="/qbank/browse?state=unattempted" className="secondary-button">Not yet attempted</Link>
        <Link href="/qbank/browse?state=incorrect" className="secondary-button">Review incorrect</Link>
        <Link href="/qbank/browse?state=bookmarked" className="secondary-button">
          Bookmarks ({o.bookmarked_questions})
        </Link> */}
        <Link href="/qbank/history" className="secondary-button">Attempt history</Link>
      </div>

      <section aria-labelledby="qb-stats">
        <h2 id="qb-stats" className="section-title" style={{ fontSize: "1.05rem" }}>Your progress</h2>
        <div className="qb-stat-grid">
          <StatCard label="Questions available" value={o.available_questions} />
          {/**
          <StatCard label="Unique questions answered" value={o.unique_questions_answered} note="Each question counted once" />
          <StatCard label="Total attempts" value={o.total_attempts} note="Includes repeat attempts" />
          <StatCard label="Correct attempts" value={o.correct_attempts} />
          */}
          <StatCard
            label="Attempted"
            value={overallProgress === null ? "—" : `${overallProgress}%`}
          />

          {/**
          <StatCard label="Currently correct" value={o.currently_correct} note="Latest attempt was correct" />
          */}
        </div>
      </section>

      {/**}
      <section aria-labelledby="qb-focus">
        
        <h2 id="qb-focus" className="section-title" style={{ fontSize: "1.05rem" }}>Strengths and weaknesses</h2>
        {weak.length === 0 && strong.length === 0 ? (
          <p className="muted-copy">
            Answer at least {MIN_ATTEMPTS_FOR_FEEDBACK} questions in a topic to see where you are
            strong and where to focus.
          </p>
        ) : (
          <div className="qb-two-col">
            <div className="qb-card">
              <h3 className="qb-subhead">Needs work (below 60%)</h3>
              {weak.length === 0 ? <p className="muted-copy" style={{ margin: 0 }}>Nothing flagged. Well done.</p> : (
                <ul className="qb-plain-list">
                  {weak.map((t) => (
                    <li key={t.topic_id}>
                      <Link href={`/qbank/browse?scope=t:${t.topic_id}`} className="text-link">{t.topic_title}</Link>
                      <span className="muted-copy"> · {accuracy(t.correct_attempts, t.attempts)}% of {t.attempts} attempts</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="qb-card">
              <h3 className="qb-subhead">Strongest (80% or more)</h3>
              {strong.length === 0 ? <p className="muted-copy" style={{ margin: 0 }}>Keep practising to build strengths.</p> : (
                <ul className="qb-plain-list">
                  {strong.map((t) => (
                    <li key={t.topic_id}>
                      <Link href={`/qbank/browse?scope=t:${t.topic_id}`} className="text-link">{t.topic_title}</Link>
                      <span className="muted-copy"> · {accuracy(t.correct_attempts, t.attempts)}% of {t.attempts} attempts</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>
      */}

      <section aria-labelledby="qb-topics">
        {/**<h2 id="qb-topics" className="section-title" style={{ fontSize: "1.05rem" }}>Subjects and topics</h2>*/}
        <div style={{ display: "grid", gap: "1rem" }}>
          {groups.map((g) => (
            <div key={g.subject_id} className="qb-card">
              <div className="qb-group-head">
                <div>
                  <h3 className="qb-subhead" style={{ margin: 0 }}>{g.subject_title}</h3>
                  <p className="muted-copy" style={{ margin: 0, fontSize: "0.8rem" }}>
                    {g.course_title} · {g.available} question{g.available === 1 ? "" : "s"} · {g.attempts} attempt{g.attempts === 1 ? "" : "s"}
                  </p>
                </div>
                <div style={{ minWidth: "9rem" }}>
                  <AccuracyBar pct={progressPct(g.unique_answered, g.available)} label="Attempted" />
                </div>
                {/** <div style={{ minWidth: "9rem" }}><AccuracyBar pct={accuracy(g.correct_attempts, g.attempts)} /></div> */}
                {g.available > 0 && (
                  <Link href={`/qbank/browse?scope=s:${g.subject_id}`} className="secondary-button">Practise subject</Link>
                )}
              </div>

              {/**
              <div className="qb-table-wrap qb-desktop-only" style={{ marginTop: "0.8rem" }}>
                <table className="qb-table">
                  <thead>
                    <tr>
                      <th scope="col">Topic</th>
                      <th scope="col">Questions</th>
                      <th scope="col">Attempts</th>
                      <th scope="col">Unique answered</th>
                      <th scope="col">Accuracy</th>
                      <th scope="col"><span className="qb-sr-only">Practise</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.topics.map((t) => {
                      const s = strengthOf(t.attempts, t.correct_attempts);
                      return (
                        <tr key={t.topic_id}>
                          <td>
                            {t.topic_title}
                            {s !== "too-few" && <span className="qb-chip" data-tone={s} style={{ marginLeft: "0.5rem" }}>{STRENGTH_LABEL[s]}</span>}
                          </td>
                          <td>{t.available}</td>
                          <td>{t.attempts}</td>
                          <td>{t.unique_answered}</td>
                          <td style={{ minWidth: "8rem" }}><AccuracyBar pct={accuracy(t.correct_attempts, t.attempts)} /></td>
                          <td>
                            {t.available > 0 ? (
                              <Link href={`/qbank/browse?scope=t:${t.topic_id}`} className="text-link">Practise</Link>
                            ) : (
                              <span className="muted-copy">None available</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              

              <ul className="qb-topic-cards qb-mobile-only" aria-label={`Topics in ${g.subject_title}`}>
                {g.topics.map((t) => {
                  const s = strengthOf(t.attempts, t.correct_attempts);
                  return (
                    <li key={t.topic_id} className="qb-topic-card">
                      <div className="qb-topic-card-head">
                        <span className="qb-topic-title">{t.topic_title}</span>
                        {s !== "too-few" && <span className="qb-chip" data-tone={s}>{STRENGTH_LABEL[s]}</span>}
                      </div>
                      <p className="qb-topic-numbers">
                        <span>{t.available} question{t.available === 1 ? "" : "s"}</span>
                        <span>{t.attempts} attempt{t.attempts === 1 ? "" : "s"}</span>
                        <span>{t.unique_answered} unique</span>
                      </p>
                      <AccuracyBar pct={accuracy(t.correct_attempts, t.attempts)} />
                      {t.available > 0 ? (
                        <Link href={`/qbank/browse?scope=t:${t.topic_id}`} className="secondary-button" style={{ justifyContent: "center" }}>
                          Practise this topic
                        </Link>
                      ) : (
                        <span className="muted-copy" style={{ fontSize: "0.85rem" }}>No questions available yet</span>
                      )}
                    </li>
                  );
                })}
              </ul>
              */}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}