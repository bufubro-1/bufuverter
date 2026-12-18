import type { ToolDefinition } from '../../types/tool';

export type Format = 'mp4' | 'mp3';

export interface SiteConfig {
  slug: string;
  site: string;
  example: string;
  formats: readonly [Format, ...Format[]];
  keywords: readonly string[];
}

const VIDEO_KEYWORDS = ['video', 'download', 'mp4', 'mp3', 'link'];
const AUDIO_KEYWORDS = ['music', 'audio', 'download', 'mp3', 'link'];
const VIDEO_FORMATS: readonly [Format, ...Format[]] = ['mp4', 'mp3'];
const AUDIO_FORMATS: readonly [Format, ...Format[]] = ['mp3'];

export const SITES: readonly SiteConfig[] = [
  { slug: 'youtube-video-downloader', site: 'YouTube', example: 'https://www.youtube.com/watch?v=...', formats: VIDEO_FORMATS, keywords: ['youtube', 'shorts'] },
  { slug: 'x-video-downloader', site: 'X', example: 'https://x.com/user/status/...', formats: VIDEO_FORMATS, keywords: ['x', 'twitter'] },
  { slug: 'instagram-video-downloader', site: 'Instagram', example: 'https://www.instagram.com/reel/...', formats: VIDEO_FORMATS, keywords: ['instagram', 'reels'] },
  { slug: 'tiktok-video-downloader', site: 'TikTok', example: 'https://www.tiktok.com/@user/video/...', formats: VIDEO_FORMATS, keywords: ['tiktok'] },
  { slug: 'facebook-video-downloader', site: 'Facebook', example: 'https://www.facebook.com/watch?v=...', formats: VIDEO_FORMATS, keywords: ['facebook', 'fb'] },
  { slug: 'reddit-video-downloader', site: 'Reddit', example: 'https://www.reddit.com/r/.../comments/...', formats: VIDEO_FORMATS, keywords: ['reddit'] },
  { slug: 'vimeo-video-downloader', site: 'Vimeo', example: 'https://vimeo.com/...', formats: VIDEO_FORMATS, keywords: ['vimeo'] },
  { slug: 'pinterest-video-downloader', site: 'Pinterest', example: 'https://www.pinterest.com/pin/...', formats: VIDEO_FORMATS, keywords: ['pinterest'] },
  { slug: 'twitch-video-downloader', site: 'Twitch', example: 'https://clips.twitch.tv/...', formats: VIDEO_FORMATS, keywords: ['twitch', 'clips'] },
  { slug: 'bilibili-video-downloader', site: 'Bilibili', example: 'https://www.bilibili.com/video/BV...', formats: VIDEO_FORMATS, keywords: ['bilibili'] },
  { slug: 'bluesky-video-downloader', site: 'Bluesky', example: 'https://bsky.app/profile/.../post/...', formats: VIDEO_FORMATS, keywords: ['bluesky', 'bsky'] },
  { slug: 'dailymotion-video-downloader', site: 'Dailymotion', example: 'https://www.dailymotion.com/video/...', formats: VIDEO_FORMATS, keywords: ['dailymotion'] },
  { slug: 'loom-video-downloader', site: 'Loom', example: 'https://www.loom.com/share/...', formats: VIDEO_FORMATS, keywords: ['loom'] },
  { slug: 'newgrounds-video-downloader', site: 'Newgrounds', example: 'https://www.newgrounds.com/portal/view/...', formats: VIDEO_FORMATS, keywords: ['newgrounds'] },
  { slug: 'ok-ru-video-downloader', site: 'OK.ru', example: 'https://ok.ru/video/...', formats: VIDEO_FORMATS, keywords: ['ok', 'odnoklassniki'] },
  { slug: 'rutube-video-downloader', site: 'Rutube', example: 'https://rutube.ru/video/...', formats: VIDEO_FORMATS, keywords: ['rutube'] },
  { slug: 'snapchat-video-downloader', site: 'Snapchat', example: 'https://www.snapchat.com/spotlight/...', formats: VIDEO_FORMATS, keywords: ['snapchat', 'spotlight'] },
  { slug: 'soundcloud-downloader', site: 'SoundCloud', example: 'https://soundcloud.com/artist/track', formats: AUDIO_FORMATS, keywords: ['soundcloud'] },
  { slug: 'streamable-video-downloader', site: 'Streamable', example: 'https://streamable.com/...', formats: VIDEO_FORMATS, keywords: ['streamable'] },
  { slug: 'tumblr-video-downloader', site: 'Tumblr', example: 'https://www.tumblr.com/blog/post/...', formats: VIDEO_FORMATS, keywords: ['tumblr'] },
  { slug: 'vk-video-downloader', site: 'VK', example: 'https://vk.com/video...', formats: VIDEO_FORMATS, keywords: ['vk', 'vkontakte'] }
];

const load = () => import('./batch-m12-1-ui');

const TOOLS: readonly ToolDefinition[] = SITES.map(({ slug, formats, keywords }) => ({
  slug,
  category: 'video',
  milestone: 'M12.1',
  online: true,
  keywords: [...(formats.includes('mp4') ? VIDEO_KEYWORDS : AUDIO_KEYWORDS), ...keywords],
  load
}));

export default TOOLS;
