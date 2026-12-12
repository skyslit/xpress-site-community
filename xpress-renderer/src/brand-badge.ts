export function getBrandBadge() {
    return `
        <a
            id="xpress-brand-badge"
            href="https://xpress.site?utm_source=brand-badge"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Made with Xpress.Site"
            style="
                position: fixed;
                bottom: 24px;
                left: 24px;
                z-index: 9999;
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 8px 8px 8px 6px;
                background-color: #ffffff;
                border-radius: 8px;
                box-shadow: 0 2px 12px 2px rgb(0 0 0 / 27%);
                text-decoration: none;
            "
        >
            <div
                aria-hidden="true"
                style="
                    width: 18px;
                    height: 18px;
                    border-radius: 6px;
                    background-image: url('https://cdn.xpress.site/__public/Group%204%402x.png');
                    background-size: contain;
                    background-repeat: no-repeat;
                    background-position: center;
                    flex-shrink: 0;
                "
            ></div>
            <span
                style="
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                    font-size: 14px;
                    font-weight: 700;
                    color: #000000;
                    line-height: 1;
                    white-space: nowrap;
                "
            >Made With Xpress.Site</span>
        </a>
        <script>
            (function () {
                var badge = document.getElementById('xpress-brand-badge');
                if (!badge) return;

                function updateBadgeVisibility() {
                    var scrollTop = window.scrollY || document.documentElement.scrollTop;
                    var scrollHeight = document.documentElement.scrollHeight;
                    var clientHeight = document.documentElement.clientHeight;
                    var atBottom = scrollTop + clientHeight >= scrollHeight - 180;

                    badge.style.display = atBottom ? 'none' : 'flex';
                }

                window.addEventListener('scroll', updateBadgeVisibility, { passive: true });
                window.addEventListener('resize', updateBadgeVisibility, { passive: true });
                updateBadgeVisibility();
            })();
        </script>
    `.trim();
}
