<?php

namespace App\Mail;

use App\Models\OrderPaymentReceipt;
use App\Support\Branding;
use App\Support\EmailContacts;
use App\Support\PaymentReceiptTemplate;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Mail\Mailables\Headers;
use Symfony\Component\Mime\Email;
use Symfony\Component\Mime\Part\DataPart;

final class PaymentReceipt extends Mailable
{
    private const LOGO_CID = 'fmrc-receipt-logo@ucn-fabmanlab.com';

    private string $logoSource = '';

    public function __construct(private OrderPaymentReceipt $receipt, private ?string $samplePdf = null)
    {
        $logo = PaymentReceiptTemplate::logo($receipt);
        if ($logo !== '') {
            [$type, $encoded] = explode(';base64,', $logo, 2);
            $this->logoSource = 'cid:'.self::LOGO_CID;
            $this->withSymfonyMessage(static function (Email $message) use ($type, $encoded): void {
                $image = new DataPart(base64_decode($encoded), 'FMRC logo', substr($type, 5));
                $message->addPart($image->asInline()->setContentId(self::LOGO_CID));
            });
        }
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            from: new Address(config('mail.from.address'), Branding::mailFromName()),
            subject: PaymentReceiptTemplate::subject($this->receipt),
        );
    }

    public function headers(): Headers
    {
        return new Headers(messageId: $this->receipt->exists ? strtolower($this->receipt->number()).'@ucn-fabmanlab.com' : null);
    }

    public function content(): Content
    {
        $frontend = rtrim((string) config('app.frontend_url'), '/');
        $base = EmailContacts::https($frontend) ? $frontend : 'https://ucn-fabmanlab.com';
        $orderUrl = $this->receipt->exists ? $base.'/home-page/?orders=1&order_id='.$this->receipt->order_id : null;

        return new Content(htmlString: PaymentReceiptTemplate::email($this->receipt, $this->logoSource, $orderUrl));
    }

    public function attachments(): array
    {
        $attachment = $this->samplePdf === null
            ? Attachment::fromStorageDisk('local', $this->receipt->pdfPath())
            : Attachment::fromData(fn () => $this->samplePdf, $this->receipt->filename());

        return [$attachment->as($this->receipt->filename())->withMime('application/pdf')];
    }
}
