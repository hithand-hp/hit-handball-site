document.addEventListener('DOMContentLoaded', () => {
    
    // --- Loader ---
    const loader = document.getElementById('loader');
    if (loader) {
        setTimeout(() => {
            loader.classList.add('hidden');
        }, 1500);
    }

    // --- Header Scroll Effect & Inversion ---
    const header = document.getElementById('header');
    const heroSection = document.querySelector('.hero');
    
    if (header) {
        window.addEventListener('scroll', () => {
            if (window.scrollY > 50) {
                header.classList.add('scrolled');
            } else {
                header.classList.remove('scrolled');
            }
        });
    }

    // Make hero header inverted initially (white text)
    if(header && heroSection) {
        header.classList.add('inverted');
    }

    // --- Mobile Menu Toggle ---
    const menuTrigger = document.getElementById('menu-trigger');
    const mobileMenu = document.getElementById('mobile-menu');
    
    if (menuTrigger && mobileMenu) {
        menuTrigger.addEventListener('click', () => {
            menuTrigger.classList.toggle('active');
            mobileMenu.classList.toggle('active');
            document.body.style.overflow = menuTrigger.classList.contains('active') ? 'hidden' : '';
        });
    }

    // --- Scroll Fade In Animation ---
    const fadeElements = document.querySelectorAll('.fade-in');

    if ('IntersectionObserver' in window) {
        const observerOptions = {
            root: null,
            rootMargin: '0px',
            threshold: 0.15
        };

        const fadeObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    observer.unobserve(entry.target);
                }
            });
        }, observerOptions);

        fadeElements.forEach(el => {
            fadeObserver.observe(el);
        });
    } else {
        // Older browsers: show content immediately instead of leaving it hidden.
        fadeElements.forEach(el => {
            el.classList.add('is-visible');
        });
    }

    // --- Parallax Effect on Images ---
    const parallaxImages = document.querySelectorAll('.parallax');
    
    window.addEventListener('scroll', () => {
        const scrolled = window.scrollY;
        
        parallaxImages.forEach(img => {
            if (img.closest('.concept-images') && window.innerWidth <= 768) {
                img.style.transform = '';
                return;
            }

            const speed = img.getAttribute('data-speed') || 0.4;
            // Only apply parallax if in viewport (simple check)
            const rect = img.getBoundingClientRect();
            if(rect.top < window.innerHeight && rect.bottom > 0) {
                const yPos = -(scrolled * speed * 0.1);
                img.style.transform = `translateY(${yPos}px)`;
            }
        });
    });

    // --- Catchphrase Reveal Animation ---
    const reveals = document.querySelectorAll('.reveal-text span');
    setTimeout(() => {
        reveals.forEach((el, index) => {
            el.style.animation = `revealAnim 1s cubic-bezier(0.16, 1, 0.3, 1) ${0.5 + index * 0.2}s forwards`;
        });
    }, 1500); // after loader

    // Inject CSS for reveal anim dynamically or expect it in CSS
    const style = document.createElement('style');
    style.innerHTML = `
        .reveal-text span {
            transform: translateY(100%);
            opacity: 0;
            display: inline-block;
        }
        @keyframes revealAnim {
            to {
                transform: translateY(0);
                opacity: 1;
            }
        }
    `;
    document.head.appendChild(style);

    // --- Countdown Timer ---
    function updateCountdown() {
        const now = new Date().getTime();
        const targetDate = Number(window.handballNextMatchTimestamp);

        if (!Number.isFinite(targetDate) || targetDate <= 0) {
            document.getElementById('days').innerText = "00";
            document.getElementById('hours').innerText = "00";
            document.getElementById('minutes').innerText = "00";
            document.getElementById('seconds').innerText = "00";
            return;
        }

        const distance = targetDate - now;

        if (distance < 0) {
            document.getElementById('days').innerText = "00";
            document.getElementById('hours').innerText = "00";
            document.getElementById('minutes').innerText = "00";
            document.getElementById('seconds').innerText = "00";
            return;
        }

        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);

        document.getElementById('days').innerText = days.toString().padStart(2, '0');
        document.getElementById('hours').innerText = hours.toString().padStart(2, '0');
        document.getElementById('minutes').innerText = minutes.toString().padStart(2, '0');
        document.getElementById('seconds').innerText = seconds.toString().padStart(2, '0');
    }

    if(document.getElementById('countdown')){
        updateCountdown();
        setInterval(updateCountdown, 1000);
    }
});
