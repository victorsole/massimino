import { MassichatInterface } from '@/components/massichat/chat_interface'

export default function MassichatPage() {
  return (
    <div className="mx-auto max-w-5xl sm:px-4 sm:py-8">
      <h1 className="mb-3 text-xl font-bold sm:mb-6 sm:text-3xl">Massichat - AI Fitness Coach</h1>
      <MassichatInterface />
    </div>
  )
}

