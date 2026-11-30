<?php

namespace App\Http\Controllers\Api;

use App\Models\SiteSetting;
use App\Support\EmailTemplate;
use App\Support\EmailContacts;
use App\Support\PaymentMethodAvailability;
use App\Support\PaymentReceiptTemplate;
use App\Services\PaymentReceiptPdf;
use App\Support\PortalAppearanceSettings;
use App\Support\SiteSettingsVideo;
use App\Support\WebsiteContentLimits;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class SiteSettingController extends Controller
{
    /**
     * Public: Return all site settings as a flat key->value object.
     *
     * ETag/304 revalidation (same idiom as HomeSdgController::index()) lets the
     * customer pages poll this endpoint for realtime edits without re-sending
     * the base64 hero/vision artwork every time nothing has changed.
     */
    public function index(Request $request): Response|JsonResponse
    {
        $rows = SiteSetting::all(['key', 'value']);

        $data = [];
        foreach ($rows as $row) {
            if (str_starts_with((string) $row->key, 'support_')) continue;
            // The email-template overrides are back-office copy, not page
            // content. Serving ~20 KB of notification text to every customer
            // page load would be pure waste; the editor reads them through
            // /admin/email-templates instead.
            if (str_starts_with((string) $row->key, EmailTemplate::KEY_PREFIX)) {
                continue;
            }

            $data[$row->key] = $row->key === 'about_video_url' && (SiteSettingsVideo::storedFile($row->value)
                || ($request->query('media') === 'references' && SiteSettingsVideo::isEmbedded($row->value)))
                ? SiteSettingsVideo::reference($row->value)
                : $row->value;
        }

        $data = array_replace($data, PaymentMethodAvailability::publicSettings($data));

        // Expose checkout presentation and readiness without exposing credentials.
        $data['payment_gateway'] = 'paymongo';
        $provider = app(\App\Services\PayMongoService::class);
        $data['payment_gcash_ready'] = $provider->acceptsNewPayments() ? '1' : '0';
        $data['payment_checkout_method'] = $provider->checkoutMethod();
        $data['payment_checkout_label'] = $provider::checkoutLabel($provider->checkoutMethod());
        $data['payment_checkout_description'] = $provider::checkoutDescription($provider->checkoutMethod());

        $payload = ['data' => $data];

        $etag = '"' . hash('sha256', json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)) . '"';
        $headers = [
            'Cache-Control' => 'public, no-cache, must-revalidate',
            'ETag' => $etag,
        ];

        if (trim((string) $request->header('If-None-Match')) === $etag) {
            return response('', 304, $headers);
        }

        return response()->json($payload)->withHeaders($headers);
    }

    public function aboutVideo(Request $request): BinaryFileResponse
    {
        return SiteSettingsVideo::response($request);
    }

    public function uploadAboutVideo(Request $request): JsonResponse
    {
        $actor = $request->user();
        abort_unless($actor && in_array(strtolower((string) $actor->role), ['admin', 'staff'], true), 403);
        $request->validate(['video' => ['required', 'file', 'max:51200', 'mimetypes:video/mp4,video/webm,video/ogg,video/quicktime,video/x-msvideo']], [
            'video.max' => 'The video must be 50 MB or smaller.',
            'video.mimetypes' => 'Choose an MP4, WebM, OGG, MOV, or AVI video.',
        ]);

        return response()->json(['data' => SiteSettingsVideo::stage($request->file('video'), (int) $actor->id)], 201);
    }

    public function discardAboutVideo(Request $request, string $token): JsonResponse
    {
        $actor = $request->user();
        abort_unless($actor && in_array(strtolower((string) $actor->role), ['admin', 'staff'], true), 403);
        SiteSettingsVideo::discard($token, (int) $actor->id);

        return response()->json(['message' => 'Video draft discarded.']);
    }

    /**
     * Public: the browser tab icon only.
     *
     * Admin/Staff pages do not otherwise need the full site-settings payload,
     * which can contain several base64 images. Keeping this small lets the
     * shared portal shell follow the saved favicon without downloading all
     * customer-page artwork.
     */
    public function favicon(Request $request): Response|JsonResponse
    {
        $payload = [
            'data' => [
                'favicon_image' => SiteSetting::get('favicon_image'),
            ],
        ];

        $etag = '"' . hash('sha256', json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)) . '"';
        $headers = [
            'Cache-Control' => 'public, no-cache, must-revalidate',
            'ETag' => $etag,
        ];

        if (trim((string) $request->header('If-None-Match')) === $etag) {
            return response('', 304, $headers);
        }

        return response()->json($payload)->withHeaders($headers);
    }

    /**
     * Admin: Bulk upsert site settings.
     * Expects JSON body: { "hero_title": "...", "about_text": "...", ... }
     */
    public function bulkUpdate(Request $request): JsonResponse
    {
        // auth:sanctum alone would let any signed-in customer token rewrite the
        // public site content and the official report letterhead, so the role is
        // checked here with the same rule the admin dashboard uses.
        $actor = $request->user();
        $role = strtolower((string) ($actor->role ?? ''));
        if (! $actor || ! in_array($role, ['admin', 'staff'], true)) {
            return response()->json([
                'message' => 'Forbidden. Admin or staff access is required.',
            ], 403);
        }

        $input = $request->all();
        // Support settings have their own validation, revision and Admin-only
        // editor. The generic content endpoint must not bypass that contract.
        foreach (array_keys($input) as $key) {
            if (str_starts_with((string) $key, 'support_')) {
                return response()->json(['message' => 'Use the Admin Support Settings editor to change support settings.'], 403);
            }
        }

        // Staff may edit ordinary customer content, but login branding and
        // checkout availability are Admin-only, including legacy portal logos.
        // Reject the whole request before validation or writes so a mixed
        // payload cannot partially change ordinary settings.
        if ($role !== 'admin') {
            foreach ($input as $key => $value) {
                if (is_string($key) && (str_starts_with($key, 'portal_')
                    || in_array($key, PaymentMethodAvailability::SETTING_KEYS, true))) {
                    return response()->json([
                        'message' => 'Forbidden. Admin access is required to configure login portals or payment methods.',
                    ], 403);
                }
            }
        }

        PortalAppearanceSettings::rejectUnsupportedKeys($input);

        // Validate the entire payload before saving any settings so an overlong
        // field produces a field-specific 422 without a partially saved page.
        $request->validate(
            array_merge(WebsiteContentLimits::settingsRules(), PaymentMethodAvailability::rules(), PortalAppearanceSettings::rules(), [
                'about_video_upload_token' => ['sometimes', 'nullable', 'uuid'],
                'about_video_url' => ['sometimes', 'nullable', 'string', SiteSettingsVideo::validateSetting(...)],
            ]),
            WebsiteContentLimits::messages(),
        );

        // The Gmail notification copy is admin-only (see denyUnlessAdmin below),
        // and this endpoint is the back door into it: without this check a staff
        // token could rewrite all 27 notifications through the generic settings
        // route even with the editor page removed from their portal.
        if ($role !== 'admin') {
            foreach ($input as $key => $value) {
                if (is_string($key) && str_starts_with($key, EmailTemplate::KEY_PREFIX)) {
                    return response()->json([
                        'message' => 'Forbidden. Admin access is required to change email templates.',
                    ], 403);
                }
            }
        }

        if (array_key_exists(EmailContacts::KEY, $input)) $input[EmailContacts::KEY] = EmailContacts::setting($input[EmailContacts::KEY]);
        if (array_key_exists(PaymentReceiptTemplate::KEY, $input)) {
            $input[PaymentReceiptTemplate::KEY] = PaymentReceiptTemplate::setting($input[PaymentReceiptTemplate::KEY]);
        }
        $uploadToken = $input['about_video_upload_token'] ?? null;
        unset($input['about_video_upload_token']);
        if ($uploadToken) {
            $input['about_video_url'] = SiteSettingsVideo::publish($uploadToken, (int) $actor->id);
        }

        // Saving all payment switches is one operation: readers must never see
        // a partially applied enable-all or disable-all change.
        DB::transaction(function () use ($input): void {
            foreach ($input as $key => $value) {
                if (is_string($key) && $key !== '') {
                    if (in_array($key, PaymentMethodAvailability::SETTING_KEYS, true)) {
                        $value = $key === PaymentMethodAvailability::SETTING_KEYS['COD'] ? '0' : PaymentMethodAvailability::canonicalValue($value);
                    }
                    SiteSetting::set($key, $value);
                }
            }
        });

        return response()->json(['message' => 'Site settings updated successfully.']);
    }

    /**
     * Admin only: the whole Gmail notification registry — every slug with its
     * group, label, tokens, compiled-in defaults and saved override.
     *
     * Sending the defaults down is what keeps the editor page free of a second,
     * drifting copy of 27 templates' worth of wording.
     */
    public function emailTemplates(Request $request): JsonResponse
    {
        if ($denied = $this->denyUnlessAdmin($request)) {
            return $denied;
        }

        return response()->json([
            'data' => [
                'key_prefix' => EmailTemplate::KEY_PREFIX,
                'groups' => EmailTemplate::GROUPS,
                'editable_parts' => EmailTemplate::EDITABLE_PARTS,
                'clearable_parts' => EmailTemplate::CLEARABLE_PARTS,
                'templates' => EmailTemplate::registry(),
                'contact_footer' => EmailContacts::configuration(),
            ],
        ]);
    }

    /**
     * Admin only: render one notification with sample content.
     *
     * The preview runs through the same EmailTemplate::render() a real send
     * uses, so what the editor shows in its iframe is what the recipient gets.
     * Optional draft parts let the page preview an edit before it is saved.
     */
    public function previewEmailTemplate(Request $request): JsonResponse|Response
    {
        if ($denied = $this->denyUnlessAdmin($request)) {
            return $denied;
        }

        $validated = $request->validate([
            'slug' => 'required|string|max:80',
            'parts' => 'sometimes|array',
            'contact_footer' => 'sometimes|array',
            'format' => 'sometimes|in:email,pdf',
            'example' => 'sometimes|in:catalog,custom',
        ]);

        $slug = (string) $validated['slug'];

        if (! EmailTemplate::has($slug)) {
            return response()->json(['message' => 'Unknown email template.'], 404);
        }

        $contactFooter = isset($validated['contact_footer']) ? EmailContacts::validate($validated['contact_footer'], false) : null;
        if ($slug === PaymentReceiptTemplate::SLUG) {
            $template = isset($validated['parts']) ? PaymentReceiptTemplate::validate($validated['parts']) : null;
            $sample = PaymentReceiptTemplate::sample($validated['example'] ?? 'catalog', $template, $contactFooter);
            if (($validated['format'] ?? 'email') === 'pdf') {
                return response(app(PaymentReceiptPdf::class)->render($sample), 200, [
                    'Content-Type' => 'application/pdf',
                    'Cache-Control' => 'private, no-store',
                ]);
            }

            return response()->json(['data' => [
                'slug' => $slug,
                'html' => PaymentReceiptTemplate::email($sample, PaymentReceiptTemplate::logo($sample), preview: true),
                'subject' => PaymentReceiptTemplate::subject($sample),
            ]]);
        }

        if (($validated['format'] ?? 'email') === 'pdf') {
            return response()->json(['message' => 'PDF preview is available for the electronic receipt.'], 422);
        }

        $draft = [];
        foreach (EmailTemplate::EDITABLE_PARTS as $part) {
            $value = $validated['parts'][$part] ?? null;
            if (is_string($value)) {
                // 20 KB is far past any legitimate email paragraph and keeps a
                // pasted document from becoming a slow render.
                $draft[$part] = mb_substr($value, 0, 20000);
            }
        }

        return response()->json([
            'data' => [
                'slug' => $slug,
                'html' => $draft
                    ? EmailTemplate::previewDraft($slug, $draft, $contactFooter)
                    : EmailTemplate::preview($slug, $contactFooter),
            ],
        ]);
    }

    /**
     * The email-template endpoints are read-only, but the notification wording
     * goes out under the lab's name to every customer, so editing it is an
     * admin-only responsibility — the same rule Maintenance Mode uses, one step
     * stricter than the admin-or-staff gate bulkUpdate() applies to ordinary
     * page content above.
     */
    private function denyUnlessAdmin(Request $request): ?JsonResponse
    {
        $actor = $request->user();
        $role = strtolower((string) ($actor->role ?? ''));

        if (! $actor || $role !== 'admin') {
            return response()->json([
                'message' => 'Forbidden. Admin access is required to change email templates.',
            ], 403);
        }

        return null;
    }
}
