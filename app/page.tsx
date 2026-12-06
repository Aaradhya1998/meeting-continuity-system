export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-[960px] flex-col justify-center px-6 py-16">
      <div className="rounded-lg border border-[#967060] bg-[#F3FAFF] p-8">
        <h1 className="text-2xl font-semibold text-[#4A3028]">
          Meeting Continuity Engine
        </h1>
        <p className="mt-3 text-[15px] leading-[1.6] text-[#4A3028]">
          Turn recurring meeting transcripts into source-linked minutes,
          carried agendas, and pre-meeting briefs.
        </p>
      </div>
    </main>
  );
}
