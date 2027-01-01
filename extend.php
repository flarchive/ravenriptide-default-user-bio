<?php

use Flarum\Api\Endpoint\Index;
use Flarum\Extend;
use Flarum\Http\RequestUtil;
use Flarum\Http\SlugManager;
use Flarum\Http\UrlGenerator;
use Flarum\Settings\SettingsRepositoryInterface;
use Flarum\User\User;
use Illuminate\Contracts\Container\Container;
use Laminas\Diactoros\Response\JsonResponse;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\RequestHandlerInterface;
use Ralkage\LinkedAccounts\Api\Resource\LinkedAccountResource;
use Ralkage\LinkedAccounts\Model\LinkedAccount;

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
        // Runs whenever a user record is first created, however that happens:
        // normal sign-up, social login, or extensions such as Linked Accounts.
        ->listen('eloquent.creating: '.User::class, function (User $user) {
            if (! empty($user->bio)) {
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

    // Linked Accounts shows admins (and anyone with "View any user's linked
    // accounts") every link on the forum. Limit the list to the viewer's own.
    (new Extend\Conditional())
        ->whenExtensionEnabled('ralkage-linked-accounts', fn () => [
            (new Extend\ApiResource(LinkedAccountResource::class))
                ->endpoint('index', function (Index $endpoint) {
                    $original = (fn () => $this->query)->call($endpoint);

                    return $endpoint->query(function ($query, $pagination, $context, ...$rest) use ($original) {
                        $query->where('parent_user_id', $context->getActor()->id);

                        return $original($query, $pagination, $context, ...$rest);
                    });
                }),

            // The full list, for the admin-only manager on this extension's settings page.
            (new Extend\Routes('api'))
                ->get('/default-user-bio/linked-accounts', 'default-user-bio.linked-accounts', fn () => new class() implements RequestHandlerInterface {
                    public function handle(ServerRequestInterface $request): ResponseInterface
                    {
                        RequestUtil::getActor($request)->assertAdmin();

                        $params = $request->getQueryParams();
                        $search = is_string($params['q'] ?? null) ? trim($params['q']) : '';
                        $offset = max(0, (int) ($params['offset'] ?? 0));
                        $limit = 50;

                        $query = LinkedAccount::query()
                            ->with(['parentUser', 'childUser'])
                            ->whereHas('parentUser')
                            ->whereHas('childUser')
                            ->orderByDesc('id');

                        if ($search !== '') {
                            $match = fn ($users) => $users->where('username', 'like', '%'.$search.'%');

                            $query->where(fn ($links) => $links
                                ->whereHas('parentUser', $match)
                                ->orWhereHas('childUser', $match));
                        }

                        // One extra row shows whether there are more to load.
                        $links = $query->skip($offset)->take($limit + 1)->get();

                        $user = fn (User $user) => [
                            'username' => $user->username,
                            'displayName' => $user->display_name,
                            'url' => resolve(UrlGenerator::class)->to('forum')->route('user', [
                                'username' => resolve(SlugManager::class)->forResource(User::class)->toSlug($user),
                            ]),
                        ];

                        return new JsonResponse([
                            'links' => $links->take($limit)->map(fn (LinkedAccount $link) => [
                                'id' => (int) $link->id,
                                'parent' => $user($link->parentUser),
                                'child' => $user($link->childUser),
                                'createdAt' => $link->created_at?->toIso8601String(),
                            ])->values()->all(),
                            'hasMore' => $links->count() > $limit,
                        ]);
                    }
                }),
        ]),
];
