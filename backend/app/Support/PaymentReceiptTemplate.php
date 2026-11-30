<?php

namespace App\Support;

use App\Models\OrderPaymentReceipt;
use App\Models\SiteSetting;
use App\Services\OrderPaymentReceipts;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Throwable;

final class PaymentReceiptTemplate
{
    public const SLUG = 'payment_confirmed';

    public const KEY = EmailTemplate::KEY_PREFIX.self::SLUG;

    public static function defaults(): array
    {
        return EmailTemplate::defaults(self::SLUG) + ['receipt_design' => [
            'subject' => 'Electronic Receipt — {order_number}',
            'surface_color' => '#f8f3ee',
            'button_label' => 'Open My Orders',
            'logo' => '',
            'section_order' => ['details', 'items', 'totals'],
            'labels' => [
                'details' => 'Payment details', 'items' => 'Order items', 'totals' => 'Payment totals',
                'amount' => 'Amount paid', 'receipt' => 'Receipt number', 'order' => 'Order number',
                'customer' => 'Customer', 'paid_on' => 'Paid on', 'method' => 'Payment method',
                'reference' => 'Payment reference', 'quote' => 'Accepted custom quotation',
                'product' => 'Product', 'quantity' => 'Qty', 'unit_price' => 'Unit price',
                'line_total' => 'Total', 'subtotal' => 'Items subtotal', 'delivery' => 'Delivery fee',
            ],
        ]];
    }

    public static function saved(): array
    {
        try {
            $decoded = json_decode((string) SiteSetting::get(self::KEY), true);

            return is_array($decoded) && $decoded ? self::validate($decoded) : [];
        } catch (Throwable) {
            return [];
        }
    }

    public static function current(): array
    {
        return self::saved() ?: self::defaults();
    }

    public static function setting(mixed $raw): string
    {
        if ($raw === '' || $raw === null) {
            return '';
        }
        $parts = is_string($raw) ? json_decode($raw, true) : null;
        if (! is_array($parts)) {
            throw ValidationException::withMessages([self::KEY => 'Enter valid electronic receipt settings.']);
        }
        if (! array_key_exists('receipt_design', $parts)) {
            $parts['receipt_design'] = self::current()['receipt_design'];
        }

        return json_encode(self::validate($parts), JSON_THROW_ON_ERROR);
    }

    public static function validate(array $parts): array
    {
        if (array_diff(array_keys($parts), [...EmailTemplate::EDITABLE_PARTS, 'receipt_design'])) {
            throw ValidationException::withMessages([self::KEY => 'Only the receipt design and wording can be edited.']);
        }
        $defaults = self::defaults();
        $defaultDesign = $defaults['receipt_design'];
        $allowedDesign = implode(',', array_keys($defaultDesign));
        $allowedLabels = implode(',', array_keys($defaultDesign['labels']));
        $allowedSections = implode(',', $defaultDesign['section_order']);
        $validated = Validator::make($parts, [
            'header_title' => ['sometimes', 'required', 'string', 'max:120'],
            'header_subtitle' => ['nullable', 'string', 'max:160'],
            'header_color' => ['sometimes', 'required', 'regex:/^#[a-f0-9]{6}$/iD'],
            'body_heading' => ['sometimes', 'required', 'string', 'max:160'],
            'body_text' => ['sometimes', 'required', 'string', 'max:4000'],
            'footer_note' => ['nullable', 'string', 'max:1000'],
            'receipt_design' => ['sometimes', 'array:'.$allowedDesign],
            'receipt_design.subject' => ['sometimes', 'required', 'string', 'max:160', 'not_regex:/[\x00-\x1f\x7f]/'],
            'receipt_design.surface_color' => ['sometimes', 'required', 'regex:/^#[a-f0-9]{6}$/iD'],
            'receipt_design.button_label' => ['sometimes', 'required', 'string', 'max:50'],
            'receipt_design.logo' => ['nullable', 'string', 'max:87410', function ($attribute, $value, $fail): void {
                if ($value !== '' && ! self::validLogo($value)) {
                    $fail('Choose a PNG or JPEG logo up to 256 pixels and 64 KB.');
                }
            }],
            'receipt_design.section_order' => ['sometimes', 'list', 'size:3'],
            'receipt_design.section_order.*' => ['required', 'distinct', 'in:'.$allowedSections],
            'receipt_design.labels' => ['sometimes', 'array:'.$allowedLabels],
            'receipt_design.labels.*' => ['required', 'string', 'max:48'],
        ])->validate();

        foreach (EmailTemplate::EDITABLE_PARTS as $key) {
            if (array_key_exists($key, $validated)) {
                $defaults[$key] = trim((string) $validated[$key]);
            }
        }
        foreach (['header_title', 'body_heading', 'body_text'] as $key) {
            if ($defaults[$key] === '') {
                throw ValidationException::withMessages([$key => 'Complete the receipt title and message fields.']);
            }
        }

        $design = array_replace($defaultDesign, $validated['receipt_design'] ?? []);
        $design['logo'] = $design['logo'] ?? '';
        $design['subject'] = trim($design['subject']);
        $design['button_label'] = trim($design['button_label']);
        $design['labels'] = array_map('trim', array_replace($defaultDesign['labels'], $design['labels']));
        if ($design['subject'] === '' || $design['button_label'] === '' || in_array('', $design['labels'], true)) {
            throw ValidationException::withMessages(['receipt_design' => 'Fill in the receipt subject, button, and labels.']);
        }
        if (self::contrast($defaults['header_color'], '#ffffff') < 4.5 || self::contrast($defaults['header_color'], $design['surface_color']) < 4.5
            || self::contrast('#26292e', $design['surface_color']) < 4.5) {
            throw ValidationException::withMessages(['header_color' => 'Choose a darker header color and a lighter receipt background so the text is readable.']);
        }
        $defaults['header_color'] = strtolower($defaults['header_color']);
        $design['surface_color'] = strtolower($design['surface_color']);
        $defaults['receipt_design'] = $design;

        return $defaults;
    }

    private static function validLogo(string $uri): bool
    {
        if (! preg_match('/^data:image\/(png|jpeg);base64,([A-Za-z0-9+\/=]+)$/D', $uri, $parts)) {
            return false;
        }
        $bytes = base64_decode($parts[2], true);
        if ($bytes === false || strlen($bytes) > 65536) {
            return false;
        }
        $image = @getimagesizefromstring($bytes);

        return $image && $image['mime'] === 'image/'.$parts[1] && min($image[0], $image[1]) > 0 && max($image[0], $image[1]) <= 256;
    }

    private static function contrast(string $a, string $b): float
    {
        $luminance = static function (string $color): float {
            $rgb = array_map(static function ($component) {
                $value = hexdec($component) / 255;

                return $value <= 0.04045 ? $value / 12.92 : (($value + 0.055) / 1.055) ** 2.4;
            }, str_split(substr($color, 1), 2));

            return $rgb[0] * 0.2126 + $rgb[1] * 0.7152 + $rgb[2] * 0.0722;
        };
        [$first, $second] = [$luminance($a), $luminance($b)];

        return (max($first, $second) + 0.05) / (min($first, $second) + 0.05);
    }

    public static function logo(OrderPaymentReceipt $receipt): string
    {
        $custom = $receipt->snapshot['template']['receipt_design']['logo'] ?? '';
        if (is_string($custom) && $custom !== '' && self::validLogo($custom)) {
            return $custom;
        }
        $path = public_path('images/FMRC Logo.png');

        return is_readable($path) ? 'data:image/png;base64,'.base64_encode(file_get_contents($path)) : '';
    }

    private static function tokens(OrderPaymentReceipt $receipt): array
    {
        $details = $receipt->snapshot;

        return [
            'customer_name' => $details['customer_name'], 'order_number' => $details['order_number'],
            'receipt_number' => $receipt->number(), 'amount' => OrderPaymentReceipts::pesos($details['amount_centavos']),
            'status' => 'Payment confirmed',
        ];
    }

    public static function subject(OrderPaymentReceipt $receipt): string
    {
        $subject = $receipt->snapshot['template']['receipt_design']['subject'] ?? self::defaults()['receipt_design']['subject'];
        $tokens = [];
        foreach (self::tokens($receipt) as $key => $value) {
            $tokens['{'.$key.'}'] = $value;
        }
        $clean = preg_replace('/[\x00-\x1f\x7f]/', '', strtr($subject, $tokens));

        return ($receipt->snapshot['test_payment'] ? '[Test] ' : '').$clean;
    }

    public static function document(OrderPaymentReceipt $receipt): array
    {
        $details = $receipt->snapshot;
        $template = $details['template'] ?? self::defaults();
        $design = $template['receipt_design'];
        $labels = $design['labels'];
        $facts = [
            [$labels['receipt'], $receipt->number()], [$labels['order'], $details['order_number']],
            [$labels['customer'], $details['customer_name']], [$labels['paid_on'], $details['paid_on']],
            [$labels['method'], $details['method']], [$labels['reference'], $details['reference'] ?: 'Recorded by FMRC'],
        ];
        $totals = [[$labels['subtotal'], $details['subtotal_centavos']]];
        if (($details['delivery'] ?? false) || $details['shipping_centavos'] > 0) {
            $totals[] = [$labels['delivery'], $details['shipping_centavos']];
        }

        return [
            'parts' => EmailTemplate::resolve(self::SLUG, self::tokens($receipt), $template),
            'design' => $design, 'labels' => $labels, 'details' => $details,
            'facts' => $facts, 'totals' => $totals, 'money' => OrderPaymentReceipts::pesos(...),
            'contacts' => $details['contacts'] ?? EmailContacts::resolve(),
        ];
    }

    public static function email(OrderPaymentReceipt $receipt, string $logo, ?string $orderUrl = null, bool $preview = false): string
    {
        $data = self::document($receipt);
        $body = view('receipts.email-summary', $data + ['orderUrl' => $orderUrl, 'preview' => $preview])->render();

        return EmailTemplate::shell($data['parts'], $body, $data['contacts'], $logo, true);
    }

    public static function sample(string $example = 'catalog', ?array $template = null, ?array $contacts = null): OrderPaymentReceipt
    {
        $custom = $example === 'custom';
        $subtotal = $custom ? 240000 : 75000;
        $shipping = $custom ? 12500 : 0;

        return (new OrderPaymentReceipt)->forceFill(['id' => 0, 'snapshot' => [
            'order_number' => 'ORD-TEST-000123', 'customer_name' => 'Sample Customer',
            'paid_on' => 'Nov 21, 2026, 9:30 AM PHT', 'method' => $custom ? 'Advance cash at FMRC' : 'QR Ph',
            'reference' => 'DEMO-PAYMENT', 'quote' => $custom ? 'AP-TEST-0001 / Version 2' : null,
            'lines' => [[
                'name' => $custom ? 'Custom engraved acrylic desk sign' : 'Laser-engraved bamboo tumbler',
                'quantity' => 2, 'unit_centavos' => intdiv($subtotal, 2), 'total_centavos' => $subtotal,
            ]],
            'subtotal_centavos' => $subtotal, 'shipping_centavos' => $shipping, 'delivery' => $custom,
            'amount_centavos' => $subtotal + $shipping, 'test_payment' => true,
            'template' => $template ?? self::current(), 'contacts' => EmailContacts::resolve($contacts),
        ]]);
    }
}
