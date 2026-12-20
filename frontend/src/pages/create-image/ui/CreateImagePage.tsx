import { useGenerations } from '@/entities/generation'
import { Composer } from '@/features/generate-image'
import { AssetsPanel } from '@/widgets/assets-panel'
import { Sidebar } from '@/widgets/sidebar'

/** Narrow screens stack the composer and history in one scrolling page. */
export function CreateImagePage() {
  const { items, submittedId, disconnected, message, blocked, generating, generate } =
    useGenerations()

  return (
    <main
      aria-label="Create Image"
      className={`flex h-dvh min-h-[360px] gap-1 pl-1 max-md:h-auto max-md:flex-col max-md:pr-1 ${items?.length ? 'bg-results' : 'bg-promo'}`}
    >
      <title>Create Image · Pika Creation</title>
      <div className="my-1 flex w-full shrink-0 rounded-panel bg-panel pr-[3px] inset-ring inset-ring-outline md:w-composer max-md:min-h-[max(540px,70dvh)] max-md:compact:min-h-[calc(100dvh-8px)]">
        <Sidebar studio />
        <Composer
          blocked={blocked}
          generating={generating}
          message={message}
          onGenerate={generate}
        />
      </div>
      <AssetsPanel items={items} submittedId={submittedId} disconnected={disconnected} />
    </main>
  )
}
