import { getDb } from "../db";

export async function getCustomIntegrations(siteId: string, isPreview = false) {
    const db = getDb();
    const filter: Record<string, unknown> = { siteId, isConnected: true };
    if (isPreview) filter.provider = 'tawk_to';
    const integrations = await db.collection('site-integrations').find(filter).toArray();
    const customScripts = isPreview
        ? null
        : await db.collection('site-custom-scripts').findOne({ siteId });

    let integrationMeta: any = {};

    let headPrepend: any[] = [];
    let headAppend: any[] = [];
    let bodyPrepend: any[] = [];
    let bodyAppend: any[] = [];

    if (customScripts?.headScript) {
        headAppend.push({
            type: 'custom_scripts/head',
            content: customScripts.headScript
        });
    }
    if (customScripts?.bodyScript) {
        bodyAppend.push({
            type: 'custom_scripts/body',
            content: customScripts.bodyScript
        });
    }

    for (const integration of integrations) {
        integrationMeta[integration.provider] = true;

        switch (integration.provider) { 
            case 'google_analytics': {
                if (!integration.measurementId) break;
                headPrepend.push({
                    type: 'google_analytics',
                    content: `
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(integration.measurementId)}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());

  gtag('config', '${encodeURIComponent(integration.measurementId)}');
</script>`.trim()
                });
                break;
            }
            case 'microsoft_clarity': {
                if (!integration.projectId) break;

                headPrepend.push({
                    type: 'microsoft_clarity/head',
                    content: `<script type="text/javascript">
    (function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "${encodeURIComponent(integration.projectId)}");
</script>`
                });


                break;
            }
            case 'google_tag_manager': {
                if (!integration.containerId) break;

                // Remove google analytics script if it exists
                headPrepend = headPrepend.filter(item => item.type !== 'google_analytics');

                headPrepend.push({
                    type: 'google_tag_manager/head',
                    content: `
<!-- Google Tag Manager -->
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${encodeURIComponent(integration.containerId)}');</script>
<!-- End Google Tag Manager -->`.trim()
                });

                bodyPrepend.push({
                    type: 'google_tag_manager/body',
                    content: `
<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(integration.containerId)}"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->`.trim()
                });
                break;
            }
            case 'google_search_console': {
                if (!integration.verificationToken) break;

                headPrepend.push({
                    type: 'google_search_console/head',
                    content: `<meta name="google-site-verification" content="${encodeURIComponent(integration.verificationToken)}" />`.trim()
                });
                break;
            }
            case 'tawk_to': {
                if (!integration.propertyId || !integration.widgetId) break;

                // Mobile y clears sticky CTAs; WhatsApp stacks above (layout bottom-40 / lg:bottom-24).
                bodyAppend.push({
                    type: 'tawk_to/body',
                    content: `
<!--Start of Tawk.to Script-->
<script type="text/javascript">
var Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();
var pos = { desktop: { x: 20, y: 24 }, mobile: { x: 20, y: 88 } };
Tawk_API.customStyle = {
  visibility: {
    desktop: { position: 'br', xOffset: pos.desktop.x, yOffset: pos.desktop.y },
    mobile: { position: 'br', xOffset: pos.mobile.x, yOffset: pos.mobile.y }
  }
};
Tawk_API.onLoad = function () {
  function apply() {
    var p = window.matchMedia('(max-width: 1023px)').matches ? pos.mobile : pos.desktop;
    document.querySelectorAll('iframe[title="Chat widget"]').forEach(function (iframe) {
      if (iframe.offsetWidth < 40 || window.getComputedStyle(iframe).position !== 'fixed') return;
      iframe.style.setProperty('bottom', p.y + 'px', 'important');
      iframe.style.setProperty('right', p.x + 'px', 'important');
      iframe.style.setProperty('top', 'auto', 'important');
      iframe.style.setProperty('left', 'auto', 'important');
    });
  }
  apply();
  window.addEventListener('resize', apply);
};
(function(){
var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];
s1.async=true;
s1.src='https://embed.tawk.to/${encodeURIComponent(integration.propertyId)}/${encodeURIComponent(integration.widgetId)}';
s1.charset='UTF-8';
s1.setAttribute('crossorigin','*');
s0.parentNode.insertBefore(s1,s0);
})();
</script>
<!--End of Tawk.to Script-->`.trim()
                });
                break;
            }
            case 'meta_pixel': {
                if (!integration.pixelId) break;
    
                headPrepend.push({
                    type: 'meta_pixel/head',
                    content: `
<!-- Meta Pixel Code -->
<script>
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${encodeURIComponent(integration.pixelId)}');
fbq('track', 'PageView');
</script>
<noscript><img height="1" width="1" style="display:none"
src="https://www.facebook.com/tr?id=${encodeURIComponent(integration.pixelId)}&ev=PageView&noscript=1"
/></noscript>
<!-- End Meta Pixel Code -->
`.trim()
                });
                break;
            }
        }
    }

    headPrepend.push({
        type: 'integration-meta',
        content: `
<script>
    globalThis.__integrationMeta = ${JSON.stringify(integrationMeta)};
</script>
        `.trim()
    });

    let r = {
        headPrepend: headPrepend.filter(Boolean).map(item => item.content).join('\n'),
        headAppend: headAppend.filter(Boolean).map(item => item.content).join('\n'),
        bodyPrepend: bodyPrepend.filter(Boolean).map(item => item.content).join('\n'),
        bodyAppend: bodyAppend.filter(Boolean).map(item => item.content).join('\n'),
        hasTawkTo: integrationMeta.tawk_to === true,
    };

    return r;
}