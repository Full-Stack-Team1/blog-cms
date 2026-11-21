// A post's photo strip: swipe sideways, the next photo peeks in on the right, and 2+ photos show a count top right (photo post 1·2).
export function PhotoCarousel({ photos, title }: { photos: string[]; title: string }) {
  if (!photos.length) return null;
  return (
    <div className="bl-carousel">
      <ul className="bl-carousel-track" aria-label={`${title} 사진 ${photos.length}장`}>
        {photos.map((src, i) => (
          <li key={src + i}><img src={src} alt={`${title} 사진 ${i + 1}`} loading="lazy" /></li>
        ))}
      </ul>
      {photos.length > 1 && <span className="bl-carousel-count" aria-hidden>{photos.length}</span>}
    </div>
  );
}
