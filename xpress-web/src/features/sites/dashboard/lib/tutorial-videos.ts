export type TutorialVideo = {
  id: string
  title: string
  videoUrl: string
  duration: string
}

export type TutorialVideoSection = {
  id: 'basic' | 'advanced'
  title: string
  videos: TutorialVideo[]
}

export type TutorialSectionFilter = 'all' | 'basic' | 'advanced'

export const TUTORIAL_SECTION_FILTERS: {
  key: TutorialSectionFilter
  label: string
}[] = [
  { key: 'all', label: 'All' },
  { key: 'basic', label: 'Basic' },
  { key: 'advanced', label: 'Advanced' },
]

export const TUTORIAL_PLAYLIST_URL =
  'https://www.youtube.com/playlist?list=PLuvtrVsnhjSbsMdpoMi6QTqGxWax6Vfuc'

export const youtubeThumbnailUrl = (videoUrl: string): string => {
  const id = /youtu\.be\/([^?&/]+)/.exec(videoUrl)?.[1]
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
}

/** Static tutorial catalog mirrored from the mobile app (no API). */
export const TUTORIAL_VIDEO_SECTIONS: TutorialVideoSection[] = [
  {
    id: 'basic',
    title: 'Basic Videos',
    videos: [
      {
        id: 'basic-1',
        title: 'How to start your online shop in minutes',
        duration: '3:01',
        videoUrl: 'https://youtu.be/ELpZAnuKUeA',
      },
      {
        id: 'basic-2',
        title: 'Adding your logo & customizing your online shop',
        duration: '3:44',
        videoUrl: 'https://youtu.be/b-65mtPv8rw',
      },
      {
        id: 'basic-3',
        title: 'How to add products to your online shop for sale',
        duration: '3:47',
        videoUrl: 'https://youtu.be/InskjEKow2A',
      },
      {
        id: 'basic-4',
        title: 'How to see and manage your customer orders',
        duration: '3:47',
        videoUrl: 'https://youtu.be/LSN52AwPjy4',
      },
      {
        id: 'basic-5',
        title: 'Create a new manual order',
        duration: '2:14',
        videoUrl: 'https://youtu.be/8UMVdcuIxDM',
      },
      {
        id: 'basic-6',
        title: 'Getting paid: How to setup Cash on Delivery',
        duration: '1:21',
        videoUrl: 'https://youtu.be/O-MzPfxeBKU',
      },
      {
        id: 'basic-7',
        title: 'Getting paid: How to collect payment via UPI',
        duration: '4:08',
        videoUrl: 'https://youtu.be/fwjCIoCqpsY',
      },
      {
        id: 'basic-8',
        title:
          'Getting paid: How to collect cash via Credit/Debitcard or Netbanking',
        duration: '2:31',
        videoUrl: 'https://youtu.be/N5yHu34f2m4',
      },
      {
        id: 'basic-9',
        title: 'Add WhatsApp & social media buttons to your website',
        duration: '2:19',
        videoUrl: 'https://youtu.be/Xm0RLPvVy5o',
      },
      {
        id: 'basic-10',
        title: 'Connect your own custom domain',
        duration: '3:41',
        videoUrl: 'https://youtu.be/SNoZRM_Ylqo',
      },
      {
        id: 'basic-11',
        title: 'Setting up shipping & free delivery for your customers',
        duration: '5:37',
        videoUrl: 'https://youtu.be/vVDUhPG41kQ',
      },
      {
        id: 'basic-12',
        title: 'How to create Discount Coupons for your customers',
        duration: '5:21',
        videoUrl: 'https://youtu.be/6Z9WTob-LmU',
      },
    ],
  },
  {
    id: 'advanced',
    title: 'Advanced Videos',
    videos: [
      {
        id: 'advanced-1',
        title: 'Add product options like Size, Color, or Storage',
        duration: '8:56',
        videoUrl: 'https://youtu.be/dQd8wD7vzIY',
      },
      {
        id: 'advanced-2',
        title: 'How to sell customizable or personalized products',
        duration: '1:49',
        videoUrl: 'https://youtu.be/vg4K7UsfseA',
      },
      {
        id: 'advanced-3',
        title: 'Change website favicon or meta settings for SEO',
        duration: '1:03',
        videoUrl: 'https://youtu.be/yElkwpyOC2Q',
      },
      {
        id: 'advanced-4',
        title: 'Setting delivery fees based on distance & weight',
        duration: '4:37',
        videoUrl: 'https://youtu.be/Kmx_8sEfc5Y',
      },
      {
        id: 'advanced-5',
        title: 'Setting up GST & Taxes on your products',
        duration: '2:01',
        videoUrl: 'https://youtu.be/Sgd7Fisu1kg',
      },
      {
        id: 'advanced-6',
        title: 'Setup product return/refund policy',
        duration: '3:19',
        videoUrl: 'https://youtu.be/9YQcMBhNZh0',
      },
    ],
  },
]
