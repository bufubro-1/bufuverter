import { genericUserAgent } from "../../config.js";

const craftHeaders = id => ({
    "user-agent": genericUserAgent,
    "content-type": "application/json",
    origin: "https://www.loom.com",
    referer: `https://www.loom.com/share/${id}`,
    cookie: `loom_referral_video=${id};`,
    "x-loom-request-source": "loom_web_be851af",
});

async function fromTranscodedURL(id) {
    const gql = await fetch(`https://www.loom.com/api/campaigns/sessions/${id}/transcoded-url`, {
        method: "POST",
        headers: craftHeaders(id),
        body: JSON.stringify({
            force_original: false,
            password: null,
            anonID: null,
            deviceID: null
        })
    })
    .then(r => r.status === 200 && r.json())
    .catch(() => {});

    if (gql?.url?.includes('.mp4?')) {
        return gql.url;
    }
}

async function fromRawURL(id) {
    const gql = await fetch(`https://www.loom.com/api/campaigns/sessions/${id}/raw-url`, {
        method: "POST",
        headers: craftHeaders(id),
        body: JSON.stringify({
            anonID: crypto.randomUUID(),
            client_name: "web",
            client_version: "be851af",
            deviceID: null,
            force_original: false,
            password: null,
            supported_mime_types: ["video/mp4"],
        })
    })
    .then(r => r.status === 200 && r.json())
    .catch(() => {});

    if (gql?.url?.includes('.mp4?')) {
        return gql.url;
    }
}

async function getTranscript(id) {
    const gql = await fetch(`https://www.loom.com/graphql`, {
        method: "POST",
        headers: craftHeaders(id),
        body: JSON.stringify({
            operationName: "FetchVideoTranscriptForFetchTranscript",
            variables: {
                videoId: id,
                password: null,
            },
            query: `
                query FetchVideoTranscriptForFetchTranscript($videoId: ID!, $password: String) {
                    fetchVideoTranscript(videoId: $videoId, password: $password) {
                        ... on VideoTranscriptDetails {
                        captions_source_url
                        language
                        __typename
                        }
                        ... on GenericError {
                        message
                        __typename
                        }
                        __typename
                    }
                }`,
        })
    })
    .then(r => r.status === 200 && r.json())
    .catch(() => {});

    if (gql?.data?.fetchVideoTranscript?.captions_source_url?.includes('.vtt?')) {
        return gql.data.fetchVideoTranscript.captions_source_url;
    }
}

async function fromHLS(id) {
    const html = await fetch(`https://www.loom.com/share/${id}`, {
        headers: { "user-agent": genericUserAgent }
    })
    .then(r => r.status === 200 && r.text())
    .catch(() => {});

    if (!html) return;

    const masterMatch = html.match(/https:\/\/luna\.loom\.com\/[^"'<> ]+\.m3u8\?[^"'<> ]+/);
    if (!masterMatch) return;

    const masterUrl = new URL(masterMatch[0].replaceAll('&amp;', '&'));
    const policy = masterUrl.searchParams.get('Policy');
    const signature = masterUrl.searchParams.get('Signature');
    const keyPairId = masterUrl.searchParams.get('Key-Pair-Id');
    if (!policy || !signature || !keyPairId) return;

    const headers = {
        cookie: `CloudFront-Policy=${policy}; CloudFront-Signature=${signature}; CloudFront-Key-Pair-Id=${keyPairId}`
    };

    const masterText = await fetch(masterUrl, { headers })
        .then(r => r.status === 200 && r.text())
        .catch(() => {});
    if (!masterText) return;

    let bestVideo, bestBw = -1;
    for (const m of masterText.matchAll(/#EXT-X-STREAM-INF:[^\n]*BANDWIDTH=(\d+)[^\n]*\n([^\s#]+)/g)) {
        const bw = Number(m[1]);
        if (bw > bestBw) {
            bestBw = bw;
            bestVideo = new URL(m[2], masterUrl).toString();
        }
    }

    const audioUri = masterText.match(/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*URI="([^"]+)"/)?.[1];
    const audioUrl = audioUri ? new URL(audioUri, masterUrl).toString() : null;

    if (!bestVideo) return { urls: masterUrl.toString(), headers };
    return {
        urls: audioUrl ? [bestVideo, audioUrl] : bestVideo,
        headers,
    };
}

export default async function({ id, subtitleLang }) {
    let url = await fromTranscodedURL(id);
    url ??= await fromRawURL(id);

    let hls;
    if (!url) {
        hls = await fromHLS(id);
    }

    if (!url && !hls) {
        return { error: "fetch.empty" }
    }

    let subtitles;
    if (subtitleLang) {
        const transcript = await getTranscript(id);
        if (transcript) subtitles = transcript;
    }

    if (hls) {
        return {
            urls: hls.urls,
            headers: hls.headers,
            isHLS: true,
            subtitles,
            filename: `loom_${id}.mp4`,
            audioFilename: `loom_${id}_audio`
        }
    }

    return {
        urls: url,
        subtitles,
        filename: `loom_${id}.mp4`,
        audioFilename: `loom_${id}_audio`
    }
}
