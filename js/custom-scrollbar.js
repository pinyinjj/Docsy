(function() {
    'use strict';

    if (window.CustomScrollbarInitialized) return;
    window.CustomScrollbarInitialized = true;

    const boundAnchors = new WeakSet();
    let scrollListenerBound = false;

    // 添加平滑滚动行为增强
    function enhanceScrollBehavior() {
        // 为所有锚点链接添加平滑滚动
        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            if (boundAnchors.has(anchor)) return;
            boundAnchors.add(anchor);
            anchor.addEventListener('click', function (e) {
                const href = this.getAttribute('href');
                if (href !== '#' && href !== '') {
                    const target = document.querySelector(href);
                    if (target) {
                        e.preventDefault();
                        target.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start'
                        });
                    }
                }
            });
        });

        // 监听滚动事件，可以在这里添加滚动指示器等效果
        if (!scrollListenerBound) {
            scrollListenerBound = true;
            let scrollTimer = null;
            window.addEventListener('scroll', function() {
                if (scrollTimer !== null) {
                    clearTimeout(scrollTimer);
                }
                scrollTimer = setTimeout(function() {
                    // 滚动结束后的操作
                }, 150);
            }, false);
        }
    }

    enhanceScrollBehavior();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', enhanceScrollBehavior, { once: true });
    }
})();
