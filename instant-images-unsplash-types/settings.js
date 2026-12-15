(() => {
    'use strict';

    const key = document.getElementById('iist-unsplash-access-key');
    const toggle = document.getElementById('iist-show-key');
    if (!key || !toggle) {
        return;
    }

    toggle.hidden = false;
    toggle.addEventListener('click', () => {
        const show = key.type === 'password';
        key.type = show ? 'text' : 'password';
        toggle.textContent = show ? 'Hide key' : 'Show key';
    });
})();
