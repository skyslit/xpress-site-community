export function getPreviewBadge() {
    return `
        <div
            id="xpress-preview-badge"
            aria-label="Preview Mode"
            style="
                position: fixed;
                bottom: 24px;
                left: 24px;
                z-index: 2147483647;
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 8px 12px 8px 8px;
                background-color: #E849BD;
                border-radius: 10px;
            "
        >
            <span
                aria-hidden="true"
                style="
                    width: 26px;
                    height: 26px;
                    background-image: url('https://cdn.xpress.site/__public/Group%204%402x.png');
                    background-size: contain;
                    background-repeat: no-repeat;
                    background-position: center;
                    flex-shrink: 0;
                "
            ></span>
            <div style="display: flex; flex-direction: column; gap: 3px;">
                <span style="display: flex; align-items: center; gap: 6px;">
                    <span
                        style="
                            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                            font-size: 12px;
                            font-weight: 700;
                            color: #ffffff;
                            line-height: 1;
                            white-space: nowrap;
                        "
                    >Preview Mode</span>
                    <span
                        id="xpress-preview-info-btn"
                        aria-label="Preview info"
                        style="
                            position: relative;
                            width: 14px;
                            height: 16px;
                            cursor: pointer;
                            flex-shrink: 0;
                            display: inline-flex;
                            align-items: center;
                            justify-content: center;
                        "
                    >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                            <circle cx="8" cy="8" r="6.25" stroke="#ffffff" stroke-width="1.4"/>
                            <path d="M8 7.2V11.2" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>
                            <circle cx="8" cy="5.15" r="0.85" fill="#ffffff"/>
                        </svg>
                        <span
                            id="xpress-preview-info-tooltip"
                            role="tooltip"
                            style="
                                display: none;
                                position: absolute;
                                bottom: calc(100% + 10px);
                                left: 50%;
                                transform: translateX(-50%);
                                width: max-content;
                                max-width: 220px;
                                padding: 8px 10px;
                                background: #111111;
                                color: #ffffff;
                                border-radius: 8px;
                                font-size: 11px;
                                font-weight: 500;
                                line-height: 14px;
                                white-space: normal;
                                text-align: left;
                                box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
                                pointer-events: none;
                                z-index: 1;
                            "
                        >Only you can see these edits. Publish to go live.</span>
                    </span>
                </span>
                <span style="display: flex; align-items: center; gap: 5px; white-space: nowrap;">
                    <span
                        id="xpress-preview-status-dot"
                        aria-hidden="true"
                        style="
                            width: 6px;
                            height: 6px;
                            border-radius: 50%;
                            background: rgb(255, 184, 226);
                            flex-shrink: 0;
                        "
                    ></span>
                    <span
                        id="xpress-preview-status-text"
                        style="
                            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                            font-size: 10px;
                            font-weight: 500;
                            color: #ffffff;
                            line-height: 1;
                            white-space: nowrap;
                            opacity: 0.92;
                        "
                    >Connected</span>
                </span>
            </div>
        </div>
        <style>
            #xpress-preview-info-btn:hover #xpress-preview-info-tooltip {
                display: block !important;
            }
        </style>
    `.trim();
}
