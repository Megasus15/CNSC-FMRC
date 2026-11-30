<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>{{ $parts['body_heading'] }} • {{ $details['order_number'] }}</title>
    <style>
        @font-face { font-family: Montserrat; src: url("Montserrat-Regular.ttf") format("truetype"); font-weight: 400; }
        @font-face { font-family: Montserrat; src: url("Montserrat-SemiBold.ttf") format("truetype"); font-weight: 700; }
        @page { margin: 15mm 17mm 19mm; }
        * { box-sizing: border-box; }
        body { margin: 0; font-family: Montserrat, "DejaVu Sans", sans-serif; font-size: 10pt; line-height: 1.36; color: #26292e; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        .brand { table-layout: auto; }
        .brand td { vertical-align: middle; }
        .brand-mark { width: 1%; padding-right: 10pt; }
        .brand-mark img { display: block; max-width: 38pt; max-height: 38pt; }
        .brand-name { margin: 0; color: {{ $parts['header_color'] }}; font-size: 12pt; font-weight: 700; word-wrap: break-word; }
        .brand-sub { margin: 2pt 0 0; color: #57585d; font-size: 9pt; word-wrap: break-word; }
        .hero { margin: 12pt 0 8pt; background: {{ $design['surface_color'] }}; border-top: 2pt solid {{ $parts['header_color'] }}; page-break-inside: avoid; }
        .hero td { padding: 10pt 14pt; vertical-align: middle; word-wrap: break-word; }
        .hero h1 { margin: 0; color: {{ $parts['header_color'] }}; font-size: 20pt; line-height: 1.2; }
        .label { margin: 0 0 2pt; color: #57585d; font-size: 8pt; font-weight: 700; }
        .hero .total { margin: 0; color: {{ $parts['header_color'] }}; font-size: 21pt; font-weight: 700; }
        .right { text-align: right; }
        .intro { margin: 0 0 9pt; color: #57585d; font-size: 9pt; word-wrap: break-word; }
        h2 { margin: 12pt 0 5pt; color: {{ $parts['header_color'] }}; font-size: 12pt; page-break-after: avoid; word-wrap: break-word; }
        .facts td { width: 50%; padding: 5pt 9pt; vertical-align: top; border: 0.6pt solid #e4dbd6; word-wrap: break-word; }
        .value { margin: 0; font-size: 9pt; }
        .lines thead { display: table-header-group; }
        .lines tr { page-break-inside: avoid; }
        .lines th { padding: 6pt 8pt; color: {{ $parts['header_color'] }}; background: {{ $design['surface_color'] }}; font-size: 8pt; text-align: left; word-wrap: break-word; }
        .lines td { padding: 5pt 8pt; border-bottom: 0.6pt solid #e4dbd6; vertical-align: top; font-size: 9pt; word-wrap: break-word; }
        .lines .right { text-align: right; }
        .settlement { page-break-inside: avoid; }
        .receipt-closing { page-break-inside: avoid; }
        .totals td { padding: 4pt 8pt; word-wrap: break-word; }
        .totals .paid td { padding: 7pt 8pt; font-weight: 700; color: {{ $parts['header_color'] }}; background: {{ $design['surface_color'] }}; }
        .foot { margin-top: 12pt; padding-top: 8pt; border-top: 0.6pt solid #e4dbd6; color: #57585d; font-size: 8pt; page-break-inside: avoid; }
        .foot p { margin: 0 0 3pt; word-wrap: break-word; }
        .foot strong, .foot a { color: {{ $parts['header_color'] }}; }
        .test { color: {{ $parts['header_color'] }}; font-weight: 700; margin: 8pt 0 0; }
    </style>
</head>
<body>
    <table class="brand" role="presentation">
        <tr>
            @if ($logo)<td class="brand-mark"><img src="{{ $logo }}" alt="FMRC logo"></td>@endif
            <td>
                <p class="brand-name">{{ $parts['header_title'] }}</p>
                @if ($parts['header_subtitle'])<p class="brand-sub">{{ $parts['header_subtitle'] }}</p>@endif
            </td>
        </tr>
    </table>
    @if ($details['test_payment'])<p class="test">Test payment record</p>@endif
    <table class="hero" role="presentation">
        <tr>
            <td style="width:62%"><h1>{{ $parts['body_heading'] }}</h1></td>
            <td class="right">
                <p class="label">{{ $labels['amount'] }}</p>
                <p class="total">{{ $money($details['amount_centavos']) }}</p>
            </td>
        </tr>
    </table>
    <p class="intro">{!! nl2br(e($parts['body_text'])) !!}</p>

    @foreach ($design['section_order'] as $section)
        @if ($loop->last && $section !== 'items')<div class="receipt-closing">@endif
        @if ($section === 'details')
            <h2>{{ $labels[$section] }}</h2>
            <table class="facts" role="presentation">
                @foreach (array_chunk($facts, 2) as $row)
                    <tr>
                        @foreach ($row as [$label, $value])
                            <td><p class="label">{{ $label }}</p><p class="value">{{ $value }}</p></td>
                        @endforeach
                    </tr>
                @endforeach
                @if ($details['quote'])
                    <tr><td colspan="2"><p class="label">{{ $labels['quote'] }}</p><p class="value">{{ $details['quote'] }}</p></td></tr>
                @endif
            </table>
        @elseif ($section === 'items')
            <h2>{{ $labels[$section] }}</h2>
            <table class="lines">
                <thead><tr>
                    <th scope="col" style="width:46%">{{ $labels['product'] }}</th>
                    <th scope="col" class="right" style="width:12%">{{ $labels['quantity'] }}</th>
                    <th scope="col" class="right" style="width:21%">{{ $labels['unit_price'] }}</th>
                    <th scope="col" class="right" style="width:21%">{{ $labels['line_total'] }}</th>
                </tr></thead>
                <tbody>
                    @foreach ($details['lines'] as $line)
                        <tr>
                            <td>{{ $line['name'] }}</td>
                            <td class="right">{{ $line['quantity'] }}</td>
                            <td class="right">{{ $money($line['unit_centavos']) }}</td>
                            <td class="right">{{ $money($line['total_centavos']) }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @else
            <div class="settlement">
                <h2>{{ $labels[$section] }}</h2>
                <table class="totals" role="presentation">
                    @foreach ($totals as [$label, $value])
                        <tr><td style="width:65%">{{ $label }}</td><td class="right">{{ $money($value) }}</td></tr>
                    @endforeach
                    <tr class="paid"><td style="width:65%">{{ $labels['amount'] }} (PHP)</td><td class="right">{{ $money($details['amount_centavos']) }}</td></tr>
                </table>
            </div>
        @endif
        @if ($loop->last)
            <div class="foot">
                <p><strong>FMRC payment record</strong></p>
                @if ($parts['footer_note'])<p>{!! nl2br(e($parts['footer_note'])) !!}</p>@endif
                <p>
                    @if (\App\Support\EmailContacts::https($contacts['website_url'] ?? null))<a href="{{ $contacts['website_url'] }}">{{ $contacts['website_url'] }}</a>@endif
                    @if (\App\Support\EmailContacts::phone($contacts['phone'] ?? null))<span>&nbsp;&nbsp;{{ $contacts['phone'] }}</span>@endif
                    @if (\App\Support\EmailContacts::https($contacts['facebook_url'] ?? null))<span>&nbsp;&nbsp;<a href="{{ $contacts['facebook_url'] }}">Facebook</a></span>@endif
                </p>
            </div>
            @if ($section !== 'items')</div>@endif
        @endif
    @endforeach
</body>
</html>
