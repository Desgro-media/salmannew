import { Hero } from "@/components/home/Hero";
import { Marquee } from "@/components/layout/Marquee";
import { NewArrivals } from "@/components/home/NewArrivals";
import { BestSellers } from "@/components/home/BestSellers";
import { SignatureCollections } from "@/components/home/SignatureCollections";
import { FeatureSpotlight } from "@/components/home/FeatureSpotlight";
import { InstagramReels } from "@/components/home/InstagramReels";
import { NewsletterBand } from "@/components/home/NewsletterBand";
import { Reviews } from "@/components/home/Reviews";
import { getAllProducts } from "@/lib/products";
import { getHeroSlides } from "@/lib/hero-bottles";

export default async function Home() {
  // The hero shows one of the single perfumes, a different one on each load; which
  // ones are in the running is decided here, on the server, from the live
  // catalogue, so the browser only gets plain slide data.
  const heroSlides = getHeroSlides(await getAllProducts());

  return (
    <>
      <Hero slides={heroSlides} />
      <Marquee />
      <NewArrivals />
      <BestSellers />
      <InstagramReels />
      <SignatureCollections />
      <FeatureSpotlight />
      <NewsletterBand />
      <Reviews />
    </>
  );
}
