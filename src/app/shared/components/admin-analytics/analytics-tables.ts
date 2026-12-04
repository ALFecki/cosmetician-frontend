import { AnalyticsTableRow } from '../../services/admin-analytics.service';

export interface AnalyticsTableColumn {
    key: Exclude<keyof AnalyticsTableRow, 'label' | 'context'> | 'conversion';
    label: string;
    behavioral?: true;
}

interface AnalyticsTable {
    key: string;
    title: string;
    item: string;
    columns: AnalyticsTableColumn[];
    empty: string;
    behavioral?: true;
}

const catalogColumns: AnalyticsTableColumn[] = [
    { key: 'views', label: 'Просмотры', behavioral: true },
    { key: 'clicks', label: 'Открытия цены', behavioral: true },
    { key: 'carts', label: 'В корзину', behavioral: true },
    { key: 'orders', label: 'Завершено' },
    { key: 'units', label: 'Единиц' },
    { key: 'amountCents', label: 'Продажи' },
];

export const analyticsTables: AnalyticsTable[] = [
    { key: 'products', title: 'Топ товаров', item: 'Товар', columns: catalogColumns, empty: 'Товары за период не попали в отчёт.' },
    { key: 'brands', title: 'Бренды', item: 'Бренд', columns: catalogColumns, empty: 'По брендам пока нет данных.' },
    { key: 'bundles', title: 'Наборы', item: 'Набор', columns: catalogColumns, empty: 'По наборам пока нет данных.' },
    {
        key: 'delivery',
        title: 'Способы доставки',
        item: 'Способ',
        columns: [
            { key: 'views', label: 'Выбор в чекауте', behavioral: true },
            { key: 'count', label: 'Оформлено' },
            { key: 'orders', label: 'Завершено' },
        ],
        empty: 'За период нет данных о способах доставки.',
    },
    {
        key: 'payments',
        title: 'Способы оплаты',
        item: 'Способ',
        columns: [
            { key: 'count', label: 'Оформлено' },
            { key: 'orders', label: 'С подтверждением' },
        ],
        empty: 'За период нет данных о способах оплаты.',
    },
    {
        key: 'campaigns',
        title: 'Источники визитов и кампании',
        item: 'Источник',
        columns: [
            { key: 'views', label: 'Визиты' },
            { key: 'orders', label: 'Визиты с заказом' },
            { key: 'conversion', label: 'Конверсия' },
        ],
        empty: 'За период нет данных об источниках визитов.',
        behavioral: true,
    },
    {
        key: 'search',
        title: 'Поиск по магазину',
        item: 'Результат',
        columns: [
            { key: 'count', label: 'Поиски' },
            { key: 'orders', label: 'Визиты с просмотром товара' },
        ],
        empty: 'За период посетители не пользовались поиском.',
        behavioral: true,
    },
    {
        key: 'filters',
        title: 'Фильтры каталога',
        item: 'Фильтр',
        columns: [
            { key: 'count', label: 'Применения' },
            { key: 'orders', label: 'Визиты с просмотром товара' },
        ],
        empty: 'За период посетители не применяли фильтры.',
        behavioral: true,
    },
    {
        key: 'content',
        title: 'Баннеры, статьи и подборки',
        item: 'Материал',
        columns: [
            { key: 'views', label: 'Просмотры' },
            { key: 'clicks', label: 'Переходы' },
            { key: 'carts', label: 'Визиты с просмотром товара' },
            { key: 'orders', label: 'Визиты с заказом' },
        ],
        empty: 'За период нет взаимодействий с материалами магазина.',
        behavioral: true,
    },
    {
        key: 'promotions',
        title: 'Акции',
        item: 'Акция',
        columns: [
            { key: 'orders', label: 'Завершено' },
            { key: 'discountCents', label: 'Скидки' },
            { key: 'amountCents', label: 'Продажи по позициям' },
        ],
        empty: 'За период нет завершённых заказов с учтёнными акциями.',
    },
    {
        key: 'promoCodes',
        title: 'Промокоды',
        item: 'Промокод',
        columns: [
            { key: 'orders', label: 'Завершено' },
            { key: 'discountCents', label: 'Скидки' },
            { key: 'amountCents', label: 'Выручка' },
        ],
        empty: 'За период нет завершённых заказов с промокодами.',
    },
];
