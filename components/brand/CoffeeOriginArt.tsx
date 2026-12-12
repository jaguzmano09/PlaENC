import Image from 'next/image'

type ArtProps = { className?: string; variant?: 'cultivation' | 'finca' | 'path' | 'harvest' | 'canopy' | 'accounts' | 'record' | 'history' | 'market' | 'scan' | 'review' | 'rules' | 'mail' | 'settings' | 'admin' | 'edit' | 'exit' | 'drying' | 'packing' | 'portfolio' }

export function CoffeeLandscapeArt({ className, variant = 'cultivation' }: ArtProps) {
  return <Image src={'/brand/coffee/' + variant + '.webp'} width={1200} height={800} alt="" aria-hidden="true" className={className} sizes="(max-width: 640px) 100vw, 600px" />
}

export function CoffeeContourMark({ className }: ArtProps) {
  return <CoffeeLandscapeArt variant="finca" className={className} />
}
