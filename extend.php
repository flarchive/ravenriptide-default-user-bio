<?php

use Flarum\Extend;
use Flarum\Settings\SettingsRepositoryInterface;
use Flarum\User\Event\Saving;
use Illuminate\Contracts\Container\Container;

// Used until a different template is saved on the extension's settings page.
$defaultTemplate = <<<'BIO'
**Name:**
**Player/Discord Username:** (this field is optional; you can delete it if you'd like)
**Appearance**:
**Personality**:
**Greatest Desire:**
**Greatest Fear:**
**Quirks:**
   - (edit me!)
   - (edit me!)
   - (edit me!)
BIO;

return [
    (new Extend\Frontend('admin'))
        ->js(__DIR__.'/js/admin.js'),

    (new Extend\Settings())
        ->default('default-user-bio.template', $defaultTemplate),

    (new Extend\Event())
        ->listen(Saving::class, function (Saving $event) {
            $user = $event->user;

            // Only brand-new accounts that don't already have a bio.
            if ($user->exists || ! empty($user->bio)) {
                return;
            }

            $template = trim((string) resolve(SettingsRepositoryInterface::class)->get('default-user-bio.template'));

            // An empty template, or FoF User Bio being disabled, means do nothing.
            if ($template === '' || ! resolve(Container::class)->bound('fof-user-bio.formatter')) {
                return;
            }

            // FoF User Bio stores bios in parsed form, not as plain text.
            $user->bio = resolve('fof-user-bio.formatter')->parse($template);
        }),
];
