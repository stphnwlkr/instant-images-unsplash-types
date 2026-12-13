(() => {
    'use strict';

    const config = window.instantImagesSearchTypes;
    const modes = { photos: 'Photos', illustrations: 'Illustrations', users: 'Users', collections: 'Collections' };
    const orientations = { all: 'All', landscape: 'Landscape', portrait: 'Portrait', squarish: 'Square' };
    const colors = {
        all: 'All', black_and_white: 'Black & White', black: 'Black', white: 'White',
        yellow: 'Yellow', green: 'Green', orange: 'Orange', red: 'Red', purple: 'Purple',
        magenta: 'Magenta', teal: 'Teal', blue: 'Blue',
    };
    const states = new WeakMap();
    const cacheLifetime = 5 * 60 * 1000;
    const cacheLimit = 24;

    function make(tag, text = '', className = '') {
        const node = document.createElement(tag);
        node.textContent = text;
        node.className = className;
        if (tag === 'button') {
            node.type = 'button';
        }
        return node;
    }

    function unsplashActive(app) {
        return app.querySelector(':scope > .provider-nav .provider-nav--btn.active span')?.textContent.trim() === 'Unsplash';
    }

    async function request(url, options = {}) {
        const response = await fetch(url, {
            credentials: 'same-origin',
            ...options,
            headers: { 'X-WP-Nonce': config.nonce, 'Content-Type': 'application/json' },
        });
        const data = await response.json();
        if (!response.ok || data.success === false) {
            throw new Error(data.message || data.msg || 'The request could not be completed.');
        }
        return data;
    }

    function unsplashLink(url, text) {
        try {
            const target = new URL(url);
            if (target.origin === 'https://unsplash.com') {
                target.searchParams.set('utm_source', 'instant-images-search-types');
                target.searchParams.set('utm_medium', 'referral');
                const link = make('a', text);
                link.href = target.href;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                return link;
            }
        } catch {
            return make('span', text);
        }
        return make('span', text);
    }

    function updatePlusLink(link, mode, query) {
        if (!query || /^id:/i.test(query) || !['photos', 'illustrations'].includes(mode)) {
            link.hidden = true;
            return;
        }
        const slug = encodeURIComponent(query.trim().replace(/\s+/g, '-'));
        const url = new URL(`https://unsplash.com/s/${mode}/${slug}`);
        url.searchParams.set('license', 'plus');
        link.href = url.href;
        link.hidden = false;
    }

    function plusLink() {
        const link = make('a', 'Search Unsplash+ ↗', 'iist-plus');
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.hidden = true;
        return link;
    }

    function defaultFilename(id, alt, title) {
        if (String(window.instant_img_localize?.seo_filenames) !== '1') {
            return id;
        }
        let slug = (alt || title || '').normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
        if (slug.length > 60) {
            slug = slug.slice(0, 60);
            const lastWordBoundary = slug.lastIndexOf('-');
            if (lastWordBoundary > 0) {
                slug = slug.slice(0, lastWordBoundary);
            }
        }
        return slug || id;
    }

    function assetDetails(item) {
        const alt = item.alt_description || item.description || '';
        const title = 'Image by ' + (item.user?.name || 'Unsplash');
        const credit = unsplashLink(item.user?.links?.html, item.user?.name || 'Unsplash').outerHTML;
        const source = unsplashLink(item.links?.html, 'Unsplash').outerHTML;
        const attribution = `Image by ${credit} on ${source}`;
        return {
            filename: defaultFilename(item.id, alt, title),
            title,
            alt,
            caption: window.instant_img_localize?.auto_attribution ? attribution : '',
            attribution,
        };
    }

    function icon(name) {
        const node = make('i', '', 'fa fa-' + name);
        node.setAttribute('aria-hidden', 'true');
        return node;
    }

    function editAsset(trigger, upload, item) {
        const tile = trigger.closest('.iist-tile');
        if (tile.querySelector('.iist-edit') || upload.disabled) {
            return;
        }

        const details = assetDetails(item);
        const form = make('form', '', 'iist-edit');
        form.setAttribute('aria-label', 'Edit Image Details');
        const header = make('div', '', 'iist-edit-title');
        const heading = make('div');
        heading.append(make('strong', 'Edit Image Details'));
        if (item.width > 0 && item.height > 0) {
            heading.append(make('div', `${item.width} × ${item.height}`, 'iist-edit-dimensions'));
        }
        header.append(heading);
        if (item.urls?.thumb || item.urls?.small) {
            const preview = make('img', '', 'iist-edit-preview');
            preview.src = item.urls.thumb || item.urls.small;
            preview.alt = '';
            header.append(preview);
        }
        const body = make('div', '', 'iist-edit-fields');
        const fields = {};
        for (const [key, label] of Object.entries({ filename: 'Filename', title: 'Title', alt: 'Alt Text', caption: 'Caption' })) {
            const field = make(key === 'caption' ? 'textarea' : 'input');
            field.name = key;
            field.value = details[key];
            if (key === 'caption') {
                field.rows = 4;
            }
            const wrapper = make('label');
            wrapper.append(make('span', label + ':', 'iist-edit-label'));
            if (key === 'filename') {
                const filename = make('div', '', 'iist-edit-filename');
                const suffix = make('small', '.jpg');
                suffix.setAttribute('aria-hidden', 'true');
                filename.append(field, suffix);
                wrapper.append(filename);
            } else {
                wrapper.append(field);
            }
            fields[key] = field;
            body.append(wrapper);
        }

        const attribution = make('button', 'Add Image Attribution', 'button-link');
        attribution.addEventListener('click', () => {
            if (!fields.caption.value.includes(details.attribution)) {
                fields.caption.value = [fields.caption.value.trim(), details.attribution].filter(Boolean).join(' ');
            }
            fields.caption.focus();
        });
        const footer = make('div', '', 'iist-edit-actions');
        const cancel = make('button', 'Cancel', 'button');
        const save = make('button', 'Upload', 'button button-primary');
        save.type = 'submit';
        footer.append(cancel, save);
        const attributionRow = make('div', '', 'iist-edit-attribution');
        attributionRow.append(attribution);
        body.append(attributionRow);
        form.append(header, body, footer);
        const tileControls = [...tile.children];

        function close() {
            form.remove();
            tile.classList.remove('iist-editing');
            tileControls.forEach(control => { control.inert = false; });
            trigger.focus({ preventScroll: true });
        }

        cancel.addEventListener('click', close);
        form.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                close();
            }
        });
        form.addEventListener('submit', event => {
            event.preventDefault();
            event.stopPropagation();
            const edits = Object.fromEntries(new FormData(form));
            close();
            importAsset(upload, item, edits);
        });
        tileControls.forEach(control => { control.inert = true; });
        tile.classList.add('iist-editing');
        tile.append(form);
        fields.filename.focus({ preventScroll: true });
        requestAnimationFrame(() => form.scrollIntoView({ block: 'nearest' }));
    }

    async function importAsset(button, item, edits) {
        const defaults = assetDetails(item);
        const details = edits || defaults;
        const tile = button.parentElement;
        const feedback = tile.querySelector('.iist-feedback');
        const settings = window.instant_img_localize || {};
        button.disabled = true;
        tile.dataset.upload = 'loading';
        feedback.textContent = 'Uploading…';
        let uploaded;

        try {
            uploaded = await request(config.download, {
                method: 'POST',
                body: JSON.stringify({
                    provider: 'unsplash',
                    id: item.id,
                    image_url: item.urls.full,
                    filename: defaults.filename,
                    extension: 'jpg',
                    custom_filename: details.filename === defaults.filename ? '' : details.filename.replace(/\.jpg$/i, ''),
                    title: details.title,
                    alt: details.alt,
                    caption: details.caption,
                    parent_id: settings.parent_id || 0,
                    lang: settings.lang || '',
                }),
            });
        } catch (error) {
            tile.dataset.upload = 'error';
            button.disabled = false;
            feedback.textContent = error.message;
            return;
        }

        tile.dataset.upload = 'success';
        feedback.textContent = 'Added to the Media Library.';
        const frame = button.closest('.media-modal') && window.wp?.media?.frame;
        const id = Number(uploaded.attachment?.id);

        const issues = [];
        if (id && edits) {
            try {
                await request(config.media + id, {
                    method: 'POST',
                    body: JSON.stringify({ title: edits.title }),
                });
            } catch {
                issues.push('The edited title could not be saved.');
            }
        }

        if (id && frame) {
            frame.content.get()?.collection?._requery?.(true);
            frame.state()?.get('selection')?.reset([window.wp.media.attachment(id)]);
        }

        if (item.links?.download_location) {
            const ixid = new URL(item.links.download_location).searchParams.get('ixid') || '';
            try {
                await request(config.track, {
                    method: 'POST',
                    body: JSON.stringify({ id: item.id, ixid }),
                });
            } catch {
                issues.push('Unsplash download tracking failed.');
            }
        }
        if (issues.length) {
            feedback.textContent = 'Added to the Media Library. ' + issues.join(' ');
        }
    }

    function cardFor(state, item) {
        const group = !state.group && ['users', 'collections'].includes(state.mode);
        const label = group
            ? item.title || item.name || item.username || 'Open gallery'
            : item.alt_description || item.description || 'Unsplash image';
        const preview = group
            ? item.cover_photo?.urls?.small || item.profile_image?.large
            : item.urls?.small;
        if (!group && !item.urls?.full) {
            return null;
        }

        const card = make('article', '', 'iist-card' + (group ? ' iist-group' : ''));
        const tile = make('div', '', 'iist-tile');
        const button = make('button', '', 'iist-tile-action');
        if (preview) {
            const img = make('img');
            img.src = preview;
            img.alt = '';
            img.loading = 'lazy';
            if (!group && item.width > 0 && item.height > 0) {
                img.width = item.width;
                img.height = item.height;
            }
            button.append(img);
        }
        button.append(make('span', group ? label : 'Click image to upload', 'iist-tile-label'));
        if (!group) {
            button.setAttribute('aria-label', 'Import ' + label);
        }
        button.addEventListener('click', () => {
            if (group) {
                openGallery(state, state.mode === 'users' ? item.username : String(item.id), label, button);
            } else {
                importAsset(button, item);
            }
        });
        tile.append(button);
        card.append(tile);
        if (!group) {
            const meta = make('div', '', 'iist-tile-meta');
            const likes = make('span', '', 'iist-tile-likes');
            likes.title = `${item.likes ?? 0} likes`;
            likes.append(icon('heart'), document.createTextNode(String(item.likes ?? 0)));
            const source = unsplashLink(item.links?.html, '');
            source.title = 'View on Unsplash';
            source.setAttribute('aria-label', source.title);
            source.append(icon('external-link'));
            meta.append(likes, source);

            const controls = make('div', '', 'iist-tile-credit');
            const creator = unsplashLink(item.user?.links?.html, item.user?.name || 'Unsplash');
            creator.classList.add('iist-creator');
            if (item.user?.profile_image?.small) {
                const avatar = make('img');
                avatar.src = item.user.profile_image.small;
                avatar.alt = '';
                avatar.loading = 'lazy';
                creator.prepend(avatar);
            }
            const edit = make('button', '', 'iist-edit-trigger');
            edit.title = 'Edit Image Details';
            edit.setAttribute('aria-label', edit.title);
            edit.append(icon('cog'));
            edit.addEventListener('click', () => editAsset(edit, button, item));
            controls.append(creator, edit);

            const feedback = make('div', '', 'iist-feedback');
            feedback.setAttribute('role', 'status');
            tile.append(meta, controls, feedback);
        }
        return card;
    }

    function openGallery(state, group, title, opener) {
        state.returnList = {
            cards: [...state.grid.children],
            seen: state.seen,
            page: state.page,
            count: state.count.textContent,
            moreHidden: state.more.hidden,
            opener,
        };
        state.group = group;
        state.groupTitle = title;
        loadResults(state, 1);
    }

    function backToResults(state) {
        const results = state.returnList;
        state.group = '';
        state.returnList = null;
        if (!results) {
            loadResults(state, 1);
            return;
        }

        state.pending?.abort();
        state.cardObserver.disconnect();
        state.grid.replaceChildren(...results.cards);
        results.cards.forEach(card => state.cardObserver.observe(card));
        state.seen = results.seen;
        state.page = results.page;
        state.count.textContent = results.count;
        state.heading.textContent = state.query;
        state.status.textContent = '';
        state.pageStatus.textContent = '';
        state.back.hidden = true;
        state.more.disabled = false;
        state.more.hidden = results.moreHidden;
        state.more.textContent = 'Load More Images';
        results.opener.focus();
    }

    async function searchPage(cache, url, signal) {
        const key = url.href;
        const cached = cache.get(key);
        if (cached && cached.expires > Date.now()) {
            return cached.data;
        }

        cache.delete(key);
        const data = await request(url, { signal });
        if (!Array.isArray(data.results)) {
            throw new Error('Unsplash returned an invalid search response.');
        }
        if (!signal.aborted) {
            cache.set(key, { data, expires: Date.now() + cacheLifetime });
            if (cache.size > cacheLimit) {
                cache.delete(cache.keys().next().value);
            }
        }
        return data;
    }

    async function loadResults(state, page) {
        state.pending?.abort();
        const pending = new AbortController();
        state.pending = pending;

        state.more.disabled = true;
        state.more.textContent = 'Loading…';
        state.pageStatus.textContent = '';
        if (page === 1) {
            state.more.hidden = true;
            state.cardObserver.disconnect();
            state.grid.replaceChildren();
            state.seen = new Set();
            state.back.hidden = !state.group;
            state.heading.textContent = state.group ? state.groupTitle : state.query;
            state.count.textContent = '';
            updatePlusLink(state.premium, state.mode, state.query);
            state.status.textContent = 'Searching Unsplash…';
        }
        const url = new URL(config.search);
        Object.entries({ mode: state.mode, q: state.query, page, group: state.group }).forEach(([key, value]) => {
            url.searchParams.set(key, value);
        });

        if (state.mode === 'illustrations') {
            for (const [key, value] of Object.entries(state.illustrationFilters)) {
                if (value !== 'all') {
                    url.searchParams.set(key, value);
                }
            }
        }

        try {
            const data = await searchPage(state.cache, url, pending.signal);
            if (pending.signal.aborted) {
                return;
            }
            const fresh = data.results.filter(item => {
                const key = item.id ?? item.username;
                if (key == null || state.seen.has(key)) {
                    return false;
                }
                state.seen.add(key);
                return true;
            });
            const cards = fresh.map(item => cardFor(state, item)).filter(Boolean);
            state.grid.append(...cards);
            cards.forEach(card => state.cardObserver.observe(card));
            state.status.textContent = state.grid.children.length ? '' : 'No results found.';
            if (page > 1 && !cards.length) {
                state.pageStatus.textContent = 'Unsplash returned no additional results on this page.';
            }
            const total = Number.isInteger(data.total) ? data.total : state.grid.children.length;
            const plural = state.group ? 'images' : modes[state.mode].toLowerCase();
            const subject = total === 1 ? plural.slice(0, -1) : plural;
            const verb = Number.isInteger(data.total) ? 'found' : 'loaded';
            state.count.textContent = `${total.toLocaleString()} ${subject} ${verb}`;
            state.page = page;
            state.more.hidden = !data.more;
            state.more.textContent = 'Load More Images';
        } catch (error) {
            if (!pending.signal.aborted) {
                if (page > 1) {
                    state.pageStatus.textContent = error.message;
                    state.more.textContent = 'Retry Load More';
                } else {
                    state.status.textContent = error.message;
                }
            }
        } finally {
            if (!pending.signal.aborted) {
                state.more.disabled = false;
            }
        }
    }

    function setFilterMenu(dropdown, open) {
        const trigger = dropdown.querySelector('.filter-dropdown--button');
        const menu = dropdown.querySelector('.filter-dropdown--menu');
        trigger.setAttribute('aria-expanded', String(open));
        menu.setAttribute('aria-hidden', String(!open));
        menu.classList.toggle('expanded', open);
        menu.inert = !open;
    }

    function buildFilter(label, values, className, onChange) {
        const dropdown = make('div', '', 'filter-dropdown iist-dropdown ' + className);
        const trigger = make('button', '', 'filter-dropdown--button');
        const selectedLabel = make('span', '', 'filter-dropdown--button-selected');
        const selected = document.createTextNode('');
        const caret = make('i', '', 'fa fa-caret-down');
        caret.setAttribute('aria-hidden', 'true');
        selectedLabel.append(selected, caret);
        trigger.append(make('span', label, 'filter-dropdown--button-label'), selectedLabel);
        const menu = make('div', '', 'filter-dropdown--menu');
        if (label === 'Colors') {
            menu.dataset.key = 'colors';
        }
        const choices = Object.entries(values).map(([value, name]) => {
            const option = make('button', name, 'filter-dropdown--item');
            option.dataset.value = value;
            if (label === 'Colors' && value !== 'all') {
                const swatch = make('span', '', '_color iist-swatch');
                swatch.style.color = value === 'black_and_white' ? '#4b4b4b' : value;
                swatch.setAttribute('aria-hidden', 'true');
                option.append(swatch);
            }
            menu.append(option);
            return option;
        });
        dropdown.append(trigger, menu);


        function select(value) {
            selected.textContent = values[value];
            choices.forEach(option => {
                const active = option.dataset.value === value;
                option.classList.toggle('selected', active);
                option.setAttribute('aria-pressed', String(active));
            });
        }

        trigger.addEventListener('click', () => {
            setFilterMenu(dropdown, trigger.getAttribute('aria-expanded') !== 'true');
        });
        choices.forEach(option => option.addEventListener('click', () => {
            trigger.focus();
            setFilterMenu(dropdown, false);
            const value = option.dataset.value;
            select(value);
            onChange(value);
        }));
        dropdown.addEventListener('focusout', event => {
            if (!dropdown.contains(event.relatedTarget)) {
                setFilterMenu(dropdown, false);
            }
        });
        dropdown.addEventListener('keydown', event => {
            if (event.key === 'Escape' && trigger.getAttribute('aria-expanded') === 'true') {
                event.preventDefault();
                event.stopPropagation();
                trigger.focus();
                setFilterMenu(dropdown, false);
            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const wasOpen = trigger.getAttribute('aria-expanded') === 'true';
                setFilterMenu(dropdown, true);
                const index = choices.indexOf(document.activeElement);
                const next = event.key === 'ArrowDown' ? index + 1 : (index < 0 ? choices.length - 1 : index - 1);
                const choice = choices[(next + choices.length) % choices.length];
                if (wasOpen) {
                    choice.focus();
                } else {
                    requestAnimationFrame(() => {
                        if (trigger.getAttribute('aria-expanded') === 'true') {
                            choice.focus();
                        }
                    });
                }
            }
        });
        setFilterMenu(dropdown, false);
        return { element: dropdown, select };
    }

    function reset(state) {
        state.pending?.abort();
        state.cardObserver.disconnect();
        state.mode = 'photos';
        state.returnList = null;
        state.type.select('photos');
        setFilterMenu(state.type.element, false);
        state.imageFilters.forEach(filter => { filter.element.hidden = true; });
        delete state.listing.dataset.iistCustom;
        state.panel.hidden = true;
        state.summary.hidden = true;
    }

    function attach(header, app, filters) {
        const listing = header.parentElement;
        const state = { header, listing, mode: 'photos', group: '', cache: new Map() };
        state.illustrationFilters = { orientation: 'all', color: 'all' };
        const type = buildFilter('Type', modes, 'iist-type', choose);
        const imageFilters = [
            buildFilter('Orientation', orientations, 'iist-asset-filter', value => filterIllustrations('orientation', value)),
            buildFilter('Colors', colors, 'iist-asset-filter', value => filterIllustrations('color', value)),
        ];
        imageFilters.forEach(filter => filter.select('all'));
        filters.prepend(type.element, ...imageFilters.map(filter => filter.element));

        const panel = make('section', '', 'iist-results');
        const back = make('button', 'Back to results', 'button');
        const summary = make('div', '', 'iist-summary');
        const heading = make('h2');
        const details = make('div', '', 'search-header--text iist-summary-details');
        const count = make('span', '', 'iist-count');
        const clear = make('button', 'Clear Search');
        const premium = plusLink();
        const photoPremium = plusLink();
        const nativeDetails = header.querySelector(':scope > .search-header--text');
        nativeDetails.append(photoPremium);
        clear.addEventListener('click', () => nativeDetails.querySelector('button')?.click());
        details.append(count, clear, premium);
        summary.append(heading, details);
        header.prepend(summary);
        const status = make('p');
        const grid = make('div', '', 'iist-grid');
        const cardObserver = new ResizeObserver(entries => {
            for (const { target, contentRect } of entries) {
                // Two-pixel rows and a ten-pixel gutter keep mixed aspect ratios compact.
                target.style.gridRowEnd = `span ${Math.ceil((contentRect.height + 10) / 2)}`;
                const editor = target.querySelector('.iist-edit');
                if (editor) {
                    requestAnimationFrame(() => editor.scrollIntoView({ block: 'nearest' }));
                }
            }
        });
        const more = make('button', 'Load More Images', 'button');
        const pagination = make('div', '', 'iist-pagination');
        const pageStatus = make('p', '', 'iist-page-status');
        status.setAttribute('role', 'status');
        pageStatus.setAttribute('role', 'status');
        pagination.append(more, pageStatus);
        panel.append(back, status, grid, pagination);
        header.append(panel);
        Object.assign(state, { type, imageFilters, panel, back, summary, heading, count, premium, photoPremium, status, grid, cardObserver, more, pageStatus });
        states.set(app, state);
        reset(state);

        const input = app.querySelector('.control-nav--search input');
        const term = () => header.querySelector('.search-header--text strong')?.textContent.trim() || '';
        function filterIllustrations(key, value) {
            if (state.illustrationFilters[key] !== value) {
                state.illustrationFilters[key] = value;
                loadResults(state, 1);
            }
        }

        function choose(mode) {
            if (mode === state.mode) {
                return;
            }
            if (mode === 'photos') {
                reset(state);
                if (input && input.value.trim() && input.value.trim() !== term()) {
                    input.form?.requestSubmit();
                }
                return;
            }
            state.mode = mode;
            imageFilters.forEach(filter => { filter.element.hidden = mode !== 'illustrations'; });
            state.group = '';
            state.returnList = null;
            state.query = input?.value.trim() || term();
            listing.dataset.iistCustom = '';
            panel.hidden = false;
            summary.hidden = false;
            loadResults(state, 1);
        }

        back.addEventListener('click', () => backToResults(state));
        more.addEventListener('click', () => loadResults(state, state.page + 1));
    }

    function removeControls(state) {
        reset(state);
        state.type.element.remove();
        state.imageFilters.forEach(filter => filter.element.remove());
        state.panel.remove();
        state.summary.remove();
        state.photoPremium.remove();
    }

    function update() {
        document.querySelectorAll('.search-header').forEach(header => {
            const app = header.parentElement?.parentElement;
            const filters = header.querySelector('.control-nav--filters');
            const state = states.get(app);
            if (!filters || !app || !unsplashActive(app)) {
                if (state) {
                    removeControls(state);
                    states.delete(app);
                }
                return;
            }
            if (state?.header !== header || !filters.contains(state.type.element)) {
                if (state) {
                    removeControls(state);
                }
                attach(header, app, filters);
            }
            updatePlusLink(
                states.get(app).photoPremium,
                'photos',
                header.querySelector(':scope > .search-header--text strong')?.textContent.trim() || ''
            );
        });
        // React removes the search header on Clear Search.
        document.querySelectorAll('[data-iist-custom]').forEach(listing => {
            if (!listing.querySelector(':scope > .search-header')) {
                const state = states.get(listing.parentElement);
                if (state) {
                    reset(state);
                    states.delete(listing.parentElement);
                }
            }
        });
    }

    document.addEventListener('pointerdown', event => {
        document.querySelectorAll('.iist-dropdown:has([aria-expanded="true"])').forEach(dropdown => {
            if (!dropdown.contains(event.target)) {
                setFilterMenu(dropdown, false);
            }
        });
    });

    document.addEventListener('submit', event => {
        const input = event.target.querySelector?.('input[id="search-input"]');
        const app = input?.closest('.control-nav')?.parentElement;
        const state = states.get(app);
        if (!state || state.mode === 'photos' || !unsplashActive(app) || !input.value.trim()) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        state.query = input.value.trim();
        state.group = '';
        state.returnList = null;
        loadResults(state, 1);
    }, true);

    let scheduled = false;
    new MutationObserver(records => {
        if (!scheduled && records.some(record => record.type === 'childList' || record.target.classList.contains('provider-nav--btn'))) {
            scheduled = true;
            requestAnimationFrame(() => {
                scheduled = false;
                update();
            });
        }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    update();
})();
