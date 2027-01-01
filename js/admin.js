// Plain JavaScript on purpose: there is no build step.
module.exports = {};

(function () {
  // Lists every linked account on the forum, with search and unlink. Admins only.
  function LinkedAccountsManager() {
    var links = [];
    var query = '';
    var hasMore = false;
    var loading = false;
    var failed = false;
    var unlinking = null;
    var timer = null;
    var latest = 0;

    function load(append) {
      var request = ++latest; // Ignore answers to searches that have been replaced.
      loading = true;
      failed = false;

      window.app
        .request({
          method: 'GET',
          url: window.app.forum.attribute('apiUrl') + '/default-user-bio/linked-accounts',
          params: { q: query.trim(), offset: append ? links.length : 0 },
        })
        .then(function (response) {
          if (request !== latest) return;
          links = append ? links.concat(response.links) : response.links;
          hasMore = response.hasMore;
          loading = false;
          m.redraw();
        })
        .catch(function () {
          if (request !== latest) return;
          loading = false;
          failed = true;
          m.redraw();
        });
    }

    function search(value) {
      query = value;
      clearTimeout(timer);
      timer = setTimeout(function () {
        load(false);
      }, 300);
    }

    function unlink(link) {
      var message =
        'Unlink ' + link.child.username + ' from ' + link.parent.username + '? Both accounts will still exist, but they will no longer be linked.';

      if (!window.confirm(message)) return;

      unlinking = link.id;

      window.app
        .request({
          method: 'DELETE',
          url: window.app.forum.attribute('apiUrl') + '/linked-accounts/' + link.id,
        })
        .then(function () {
          unlinking = null;
          window.app.alerts.show({ type: 'success' }, link.child.username + ' was unlinked from ' + link.parent.username + '.');
          load(false);
        })
        .catch(function () {
          // Flarum has already shown the error.
          unlinking = null;
          m.redraw();
        });
    }

    function name(user) {
      var label = user.username;
      if (user.displayName !== user.username) label = user.displayName + ' (@' + user.username + ')';

      return m('a', { href: user.url, target: '_blank', rel: 'noopener' }, label);
    }

    function row(link) {
      var cell = { style: { padding: '8px 12px 8px 0', overflowWrap: 'anywhere' } };

      return m('tr', { key: link.id }, [
        m('td', cell, name(link.parent)),
        m('td', cell, name(link.child)),
        m('td', cell, link.createdAt ? new Date(link.createdAt).toLocaleDateString() : ''),
        m(
          'td',
          { style: { padding: '8px 0', textAlign: 'right' } },
          m(
            'button',
            {
              type: 'button',
              className: 'Button Button--danger',
              disabled: unlinking !== null,
              'aria-label': 'Unlink ' + link.child.username + ' from ' + link.parent.username,
              onclick: function () {
                unlink(link);
              },
            },
            unlinking === link.id ? 'Unlinking…' : 'Unlink'
          )
        ),
      ]);
    }

    function table() {
      var head = { scope: 'col', style: { textAlign: 'left', padding: '8px 12px 8px 0' } };

      return m('table', { style: { width: '100%', borderCollapse: 'collapse' } }, [
        m(
          'thead',
          m('tr', [m('th', head, 'Parent account'), m('th', head, 'Linked account'), m('th', head, 'Linked on'), m('th', { 'aria-label': 'Actions' })])
        ),
        m('tbody', links.map(row)),
      ]);
    }

    function status() {
      if (failed) return 'The list could not be loaded.';
      if (loading) return 'Loading…';
      if (!links.length) return query.trim() ? 'No linked accounts match that username.' : 'There are no linked accounts yet.';
      return '';
    }

    return {
      oninit: function () {
        load(false);
      },
      onremove: function () {
        clearTimeout(timer);
        latest++;
      },
      view: function () {
        return m('div', { className: 'Form-group' }, [
          m('label', { for: 'default-user-bio-link-search' }, 'Manage linked accounts'),
          m('div', { className: 'helpText' }, 'Every linked account on the forum. Unlinking takes effect straight away and does not delete either account.'),
          m('input', {
            id: 'default-user-bio-link-search',
            className: 'FormControl',
            type: 'search',
            placeholder: 'Search by username',
            value: query,
            oninput: function (e) {
              search(e.target.value);
            },
            onkeydown: function (e) {
              if (e.key === 'Enter') e.preventDefault(); // Don't submit the settings form.
            },
          }),
          links.length ? table() : null,
          m('p', { role: 'status' }, status()),
          failed || (hasMore && !loading)
            ? m(
                'button',
                {
                  type: 'button',
                  className: 'Button',
                  onclick: function () {
                    load(!failed);
                  },
                },
                failed ? 'Try again' : 'Load more'
              )
            : null,
        ]);
      },
    };
  }

  window.app.initializers.add('default-user-bio', function (app) {
    // The extension ID starts with the package's vendor name, so look it up.
    var id = Object.keys(flarum.extensions).find(function (key) {
      return /-default-user-bio$/.test(key);
    });

    // Flarum 2 uses app.registry, Flarum 1 uses app.extensionData.
    var registry = app.registry || app.extensionData;

    if (!id || !registry) return;

    registry.for(id).registerSetting(
      {
        setting: 'default-user-bio.template',
        type: 'textarea',
        label: 'Bio template for new accounts',
        help: 'Only accounts created from now on get this. Leave it empty to turn it off. Keep the FoF User Bio character limit well above the length of this template.',
        className: 'FormControl',
        rows: 14,
      },
      20
    );

    // Only when the Linked Accounts extension is enabled.
    if (flarum.extensions['ralkage-linked-accounts']) {
      registry.for(id).registerSetting(function () {
        return m(LinkedAccountsManager);
      }, 10);
    }
  });
})();
