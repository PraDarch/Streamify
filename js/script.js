console.log('Streamify — Initializing...');

let currentSong = new Audio();
let songs = [];
let currFolder = '';

// ─── Utilities ──────────────────────────────────────────────────────────────

function secondsToMinutesSeconds(seconds) {
    if (isNaN(seconds) || seconds < 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ─── Decode filenames for display ───────────────────────────────────────────

function cleanName(filename) {
    // Remove extension and decode URI encoding
    return decodeURIComponent(filename).replace(/\.mp3$/i, '');
}

// ─── Load songs from a folder (reads info.json which now contains songs[]) ──

async function getSongs(folder) {
    currFolder = folder;

    let info;
    try {
        const res = await fetch(`/${folder}/info.json`);
        info = await res.json();
    } catch (err) {
        console.error('Could not load info.json for', folder, err);
        return [];
    }

    songs = (info.songs || []).map(s => encodeURIComponent(s));

    // ── Populate the left panel song list ──
    const songUL = document.querySelector('.songList ul');
    songUL.innerHTML = '';

    songs.forEach((encodedSong, idx) => {
        const displayName = cleanName(decodeURIComponent(encodedSong));
        let title = displayName;
        let artist = 'Streamify';
        if (displayName.includes(' - ')) {
            const parts = displayName.split(' - ');
            artist = parts[0].trim();
            title = parts[1].trim();
        }
        songUL.innerHTML += `
            <li data-index="${idx}">
                <img class="invert" width="34" src="img/music.svg" alt="">
                <div class="info">
                    <div class="song-title">${title}</div>
                    <div class="song-artist">${artist}</div>
                </div>
                <div class="playnow">
                    <span>Play Now</span>
                    <img class="invert" src="img/play.svg" alt="">
                </div>
            </li>`;
    });

    // Attach click listeners
    document.querySelectorAll('.songList li').forEach(li => {
        li.addEventListener('click', () => {
            const idx = parseInt(li.dataset.index, 10);
            playMusic(songs[idx]);
        });
    });

    return songs;
}

// ─── Play a track ──────────────────────────────────────────────────────────

const playMusic = (track, pause = false) => {
    currentSong.src = `/${currFolder}/${track}`;

    if (!pause) {
        currentSong.play().catch(err => console.warn('Playback error:', err));
        document.getElementById('play').src = 'img/pause.svg';
    }

    // Highlight the active song in the list
    document.querySelectorAll('.songList li').forEach(li => {
        li.classList.remove('active');
        if (songs[parseInt(li.dataset.index, 10)] === track) {
            li.classList.add('active');
        }
    });

    const displayName = cleanName(decodeURIComponent(track));
    document.querySelector('.songinfo').textContent = displayName;
    document.querySelector('.songtime').textContent = '00:00 / 00:00';
};

// ─── Display all album cards ───────────────────────────────────────────────

async function displayAlbums() {
    let albumFolders;
    try {
        const res = await fetch('/songs/albums.json');
        albumFolders = await res.json();
    } catch (err) {
        console.error('Could not load albums.json:', err);
        return;
    }

    const cardContainer = document.querySelector('.cardContainer');
    cardContainer.innerHTML = '';

    for (const folder of albumFolders) {
        let info;
        try {
            const res = await fetch(`/songs/${folder}/info.json`);
            info = await res.json();
        } catch {
            continue; // skip broken folders
        }

        cardContainer.innerHTML += `
            <div class="card" data-folder="${folder}">
                <div class="play">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M5 20V4L19 12L5 20Z" stroke="#141B34" fill="#000" stroke-width="1.5" stroke-linejoin="round"/>
                    </svg>
                </div>
                <img src="/songs/${folder}/cover.jpg" alt="${info.title}" onerror="this.src='img/cover.jpg'">
                <h2>${info.title}</h2>
                <p>${info.description}</p>
            </div>`;
    }

    // Card click → load and play that album
    document.querySelectorAll('.card').forEach(card => {
        card.addEventListener('click', async () => {
            const folder = card.dataset.folder;
            songs = await getSongs(`songs/${folder}`);
            if (songs.length > 0) playMusic(songs[0]);
        });
    });
}

// ─── Main ─────────────────────────────────────────────────────────────────

async function main() {
    // Load default playlist silently (no autoplay — browsers block it)
    await getSongs('songs/ncs');
    playMusic(songs[0], true); // load but don't play yet

    // Build the album grid
    await displayAlbums();

    // ── Play/Pause button ──
    document.getElementById('play').addEventListener('click', () => {
        if (currentSong.paused) {
            currentSong.play().catch(console.warn);
            document.getElementById('play').src = 'img/pause.svg';
        } else {
            currentSong.pause();
            document.getElementById('play').src = 'img/play.svg';
        }
    });

    // ── Seekbar ──
    currentSong.addEventListener('timeupdate', () => {
        const cur = secondsToMinutesSeconds(currentSong.currentTime);
        const dur = secondsToMinutesSeconds(currentSong.duration);
        document.querySelector('.songtime').textContent = `${cur} / ${dur}`;

        const pct = (currentSong.currentTime / currentSong.duration) * 100 || 0;
        document.querySelector('.circle').style.left = pct + '%';
    });

    document.querySelector('.seekbar').addEventListener('click', e => {
        const pct = (e.offsetX / e.currentTarget.getBoundingClientRect().width) * 100;
        document.querySelector('.circle').style.left = pct + '%';
        currentSong.currentTime = (currentSong.duration * pct) / 100;
    });

    // ── Previous ──
    document.getElementById('previous').addEventListener('click', () => {
        currentSong.pause();
        const cur = decodeURIComponent(currentSong.src.split('/').pop());
        const curEncoded = encodeURIComponent(cur);
        let idx = songs.indexOf(curEncoded);
        if (idx < 0) {
            // fallback: match by decoded name
            idx = songs.findIndex(s => decodeURIComponent(s) === cur);
        }
        if (idx > 0) playMusic(songs[idx - 1]);
    });

    // ── Next ──
    document.getElementById('next').addEventListener('click', () => {
        currentSong.pause();
        const cur = decodeURIComponent(currentSong.src.split('/').pop());
        const curEncoded = encodeURIComponent(cur);
        let idx = songs.indexOf(curEncoded);
        if (idx < 0) {
            idx = songs.findIndex(s => decodeURIComponent(s) === cur);
        }
        if (idx >= 0 && idx < songs.length - 1) playMusic(songs[idx + 1]);
    });

    // Auto-advance to next song when current ends
    currentSong.addEventListener('ended', () => {
        const cur = decodeURIComponent(currentSong.src.split('/').pop());
        const curEncoded = encodeURIComponent(cur);
        let idx = songs.indexOf(curEncoded);
        if (idx < 0) idx = songs.findIndex(s => decodeURIComponent(s) === cur);
        if (idx >= 0 && idx < songs.length - 1) playMusic(songs[idx + 1]);
        else document.getElementById('play').src = 'img/play.svg';
    });

    // ── Volume ──
    const volumeInput = document.querySelector('.range input');
    volumeInput.value = 70;
    currentSong.volume = 0.7;

    volumeInput.addEventListener('input', e => {
        const vol = parseInt(e.target.value) / 100;
        currentSong.volume = vol;
        const volImg = document.querySelector('.volume > img');
        volImg.src = vol === 0 ? 'img/mute.svg' : 'img/volume.svg';
    });

    // ── Mute toggle ──
    document.querySelector('.volume > img').addEventListener('click', e => {
        if (e.target.src.includes('volume.svg')) {
            e.target.src = e.target.src.replace('volume.svg', 'mute.svg');
            currentSong.volume = 0;
            volumeInput.value = 0;
        } else {
            e.target.src = e.target.src.replace('mute.svg', 'volume.svg');
            currentSong.volume = 0.7;
            volumeInput.value = 70;
        }
    });

    // ── Hamburger (mobile) ──
    document.querySelector('.hamburger').addEventListener('click', () => {
        document.querySelector('.left').style.left = '0';
    });

    document.querySelector('.close').addEventListener('click', () => {
        document.querySelector('.left').style.left = '-120%';
    });
}

main();