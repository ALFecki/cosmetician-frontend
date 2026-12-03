export const adminOrderStatuses = [
    { value: 'Checked', label: 'Подтверждён' },
    { value: 'Processing', label: 'В обработке' },
    { value: 'InDelivery', label: 'В доставке' },
    { value: 'Delivered', label: 'Доставлен' },
    { value: 'Completed', label: 'Завершён' },
    { value: 'Cancelled', label: 'Отменён' },
];

export function adminOrderStatusLabel(status: string): string {
    return (
        adminOrderStatuses.find(option => option.value.toLowerCase() === status.toLowerCase())?.label ??
        (status === 'NotChecked' ? 'Не оформлен' : status)
    );
}

const paymentStatuses: Record<string, string> = {
    completed: 'Оплачено',
    pending: 'Ожидает оплаты',
    notpaid: 'Ожидает оплаты',
    processing: 'Обработка оплаты',
    failed: 'Ошибка оплаты',
};

export function adminOrderPaymentLabel(status: string): string {
    return paymentStatuses[status?.toLowerCase()] ?? 'Не указан';
}
