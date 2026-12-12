export type BuiltStoreAddress = {
    name: string;
    phone: string;
    fullAddress: string;
    city: string;
    pincode: string;
    state: string;
    district: string;
    country: string;
    countryCode: string;
};

export type CreateStorePayload = {
    companyName: string;
    businessCategory: string;
    platform?: string | null;
    deviceModel?: string | null;
    storeAddress?: unknown;
    howHeardAboutUs?: string;
    howHeardAboutUsDetail?: string;
};
