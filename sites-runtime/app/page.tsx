import Link from "next/link";

export default function Home() {
  return (
    <main>
      <h1>Soli&apos;s Archive</h1>
      <p>학습 아카이브를 여는 중입니다.</p>
      <Link href="/index.html">아카이브 열기</Link>
    </main>
  );
}
