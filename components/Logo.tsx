import Image from 'next/image'

export function Logo({ className = 'h-6 w-6' }: { className?: string }) {
  return <Image src="/brand/plaenc-mark.svg?v=coffee-plant-2" width={112} height={112} alt="PlaENC" className={className} unoptimized />
}
