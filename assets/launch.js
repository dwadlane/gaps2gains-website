// One finite connection sequence. Content is visible before JS and with reduced motion.
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
if(!reducedMotion.matches && 'IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      entry.target.classList.add('is-connected');
      observer.unobserve(entry.target);
    }
  },{threshold:.35});
  document.querySelectorAll('.connection-art,.closing-pulse,.inquiry-route').forEach(node=>observer.observe(node));
  reducedMotion.addEventListener('change',()=>{
    if(reducedMotion.matches){observer.disconnect();document.querySelectorAll('.is-connected').forEach(node=>node.classList.remove('is-connected'));}
  });
}
