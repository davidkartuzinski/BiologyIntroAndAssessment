import { topicParts, type Activity } from "@/lib/coaching/email.ts";

/** What the coach is told about the topic, as in the email. For coaches and parents only: it can give answers away. */
export function TopicGuide({ activity, knowsTopic }: { activity: Activity; knowsTopic: boolean }) {
  return (
    <div className="space-y-5">
      {topicParts(activity, knowsTopic).map((part) => (
        <section key={part.heading} className="space-y-2">
          <h2 className="font-heading text-xl font-medium">{part.heading}</h2>
          {part.paragraphs?.map((paragraph, index) => <p key={index} className="font-serif whitespace-pre-line">{paragraph}</p>)}
          {part.list ? <ul className="list-disc space-y-1.5 pl-6">{part.list.map((item, index) => <li key={index}>{item}</li>)}</ul> : null}
        </section>
      ))}
    </div>
  );
}
