@php($accent = $parts['header_color'])
@php($surface = $design['surface_color'])
@if ($details['test_payment'])
    <p style="margin:0 0 12px;font-size:12px;font-weight:bold;color:{{ $accent }};">Test payment record</p>
@endif
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 18px;background:{{ $surface }};border:1px solid #e4dbd6;border-radius:10px;">
    <tr><td style="padding:14px 16px;">
        <p style="margin:0 0 4px;color:#26292e;font-size:12px;font-weight:bold;">{{ $labels['amount'] }}</p>
        <p style="margin:0;color:{{ $accent }};font-size:26px;font-weight:bold;overflow-wrap:anywhere;">{{ $money($details['amount_centavos']) }}</p>
    </td></tr>
</table>

@foreach ($design['section_order'] as $section)
    <h3 style="margin:0 0 8px;color:{{ $accent }};font-size:15px;line-height:1.4;overflow-wrap:anywhere;">{{ $labels[$section] }}</h3>
    @if ($section === 'details')
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 18px;border:1px solid #e4dbd6;border-radius:10px;table-layout:fixed;color:#26292e;">
            @foreach (array_chunk($facts, 2) as $row)
                <tr>
                    @foreach ($row as [$label, $value])
                        <td width="50%" valign="top" style="padding:8px 11px;border-bottom:1px solid #e4dbd6;word-wrap:break-word;overflow-wrap:anywhere;">
                            <strong style="display:block;font-size:11px;color:#57585d;">{{ $label }}</strong>
                            <span style="font-size:13px;line-height:1.5;">{{ $value }}</span>
                        </td>
                    @endforeach
                </tr>
            @endforeach
            @if ($details['quote'])
                <tr><td colspan="2" style="padding:8px 11px;font-size:13px;word-wrap:break-word;">
                    <strong style="display:block;font-size:11px;color:#57585d;">{{ $labels['quote'] }}</strong>{{ $details['quote'] }}
                </td></tr>
            @endif
        </table>
    @elseif ($section === 'items')
        <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border-collapse:collapse;table-layout:fixed;color:#26292e;font-size:12px;line-height:1.45;">
            <thead><tr style="background:{{ $surface }};color:{{ $accent }};">
                <th width="40%" scope="col" align="left" style="padding:8px 6px;word-wrap:break-word;">{{ $labels['product'] }}</th>
                <th width="12%" scope="col" align="right" style="padding:8px 4px;word-wrap:break-word;">{{ $labels['quantity'] }}</th>
                <th width="24%" scope="col" align="right" style="padding:8px 4px;word-wrap:break-word;">{{ $labels['unit_price'] }}</th>
                <th width="24%" scope="col" align="right" style="padding:8px 6px;word-wrap:break-word;">{{ $labels['line_total'] }}</th>
            </tr></thead>
            <tbody>
                @foreach ($details['lines'] as $line)
                    <tr valign="top">
                        <td style="padding:9px 6px;border-bottom:1px solid #e4dbd6;word-wrap:break-word;overflow-wrap:anywhere;">{{ $line['name'] }}</td>
                        <td align="right" style="padding:9px 4px;border-bottom:1px solid #e4dbd6;word-wrap:break-word;">{{ $line['quantity'] }}</td>
                        <td align="right" style="padding:9px 4px;border-bottom:1px solid #e4dbd6;word-wrap:break-word;">{{ $money($line['unit_centavos']) }}</td>
                        <td align="right" style="padding:9px 6px;border-bottom:1px solid #e4dbd6;word-wrap:break-word;">{{ $money($line['total_centavos']) }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    @else
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 18px;font-size:13px;color:#26292e;table-layout:fixed;">
            @foreach ($totals as [$label, $value])
                <tr><td width="55%" style="padding:6px 10px;word-wrap:break-word;">{{ $label }}</td><td align="right" style="padding:6px 10px;word-wrap:break-word;">{{ $money($value) }}</td></tr>
            @endforeach
            <tr style="background:{{ $surface }};color:{{ $accent }};font-weight:bold;">
                <td width="55%" style="padding:9px 10px;word-wrap:break-word;">{{ $labels['amount'] }} (PHP)</td>
                <td align="right" style="padding:9px 10px;word-wrap:break-word;">{{ $money($details['amount_centavos']) }}</td>
            </tr>
        </table>
    @endif
@endforeach

@if ($orderUrl || $preview)
    <p style="margin:0 0 16px;">
        @if ($orderUrl)
            <a href="{{ $orderUrl }}" style="display:inline-block;padding:10px 16px;border-radius:8px;background:{{ $accent }};color:#fff;text-decoration:none;font-weight:bold;font-size:14px;">{{ $design['button_label'] }}</a>
        @else
            <span style="display:inline-block;padding:10px 16px;border-radius:8px;background:{{ $accent }};color:#fff;font-weight:bold;font-size:14px;">{{ $design['button_label'] }}</span>
        @endif
    </p>
@endif
<p style="margin:0 0 12px;color:#57585d;font-size:13px;line-height:1.5;">{{ $preview ? 'The sent email includes a downloadable PDF.' : 'Your PDF receipt is attached.' }}</p>
<p style="margin:0 0 6px;color:{{ $accent }};font-size:13px;"><strong>FMRC payment record</strong></p>
