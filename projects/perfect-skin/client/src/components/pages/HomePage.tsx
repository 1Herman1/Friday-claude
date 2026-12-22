import { useEffect } from 'react'
import { metaForHome } from '@ps/shared'
import { hasDemoParam } from '@/lib/demo-mode'
import { usePageMeta } from '@/hooks/usePageMeta'
import { HeroSection } from '@/components/home/HeroSection'
import { CtaTiles } from '@/components/home/CtaTiles'
import { BrandsSection } from '@/components/home/BrandsSection'
import { CategoryAccordion } from '@/components/home/CategoryAccordion'
import { BestsellerScene } from '@/components/home/BestsellerScene'
import { PopularSection } from '@/components/home/PopularSection'
import { VideoReviewsSection } from '@/components/home/VideoReviewsSection'
import { ProSection } from '@/components/home/ProSection'
import { AboutHome } from '@/components/home/AboutHome'
import { BlogSection } from '@/components/home/BlogSection'
import { HomeBlogSlot } from '@/components/home/HomeBlogSlot'
import { FaqSection } from '@/components/home/FaqSection'

export function HomePage() {
  const seo = metaForHome()
  usePageMeta({ title: seo.title, description: seo.description, path: seo.canonicalPath ?? '/' })

  useEffect(() => {
    if (!hasDemoParam()) return
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex, nofollow'
    document.head.append(robots)
    return () => robots.remove()
  }, [])

  return (
    <>
      {/* Hero */}
      <HeroSection />

      {/* WORKFLOW09: подбор — вторая секция */}
      <CtaTiles />

      {/* Brands */}
      <BrandsSection />

      {/* Categories */}
      <CategoryAccordion />

      {/* Bestsellers Scrollytelling Scene */}
      <BestsellerScene />

      {/* Video reviews */}
      <VideoReviewsSection />

      {/* Pro Section */}
      <ProSection />

      {/* WORKFLOW09: выбор покупателей — после специалистов */}
      <PopularSection />

      {/* About */}
      <AboutHome />

      {/* WORKFLOW09 PROPOSED: FAQ перед статьями; позиция ждёт решения владельца */}
      <FaqSection />

      {/* WORKFLOW09: статьи — последняя содержательная секция перед footer */}
      <HomeBlogSlot><BlogSection /></HomeBlogSlot>
    </>
  )
}
