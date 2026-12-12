import { ObjectId } from "mongodb";
import { getDb } from "./db";
import moment from 'moment-timezone';

const dataExtractors = {
    'featured-section': (section: any) => {
        return [
            `### ${section.contents.title}`,
            section.contents.description,
        ].join('\n')
    },
    'services-grid': (section: any) => {
        return [
            `### ${section.meta.title}`,
            ...section.contents.map((service: any) => { 
                return [
                    `#### ${service.title}`,
                    service.description,
                    '---'
                ].join('\n')
            }),
            '---'
        ].join('\n')
    },
    'packages-grid': (section: any) => {
        return [
            `### ${section.meta.title}`,
            ...section.contents.map((service: any) => { 
                return [
                    `#### ${service.title}`,
                    service.description,
                    '---'
                ].join('\n')
            }),
            '---'
        ].join('\n')
    },
    'testimonials': (section: any) => {
        return [
            `### ${section.meta.title}`,
            ...section.contents.map((testimonial: any) => {
                return [
                    `#### ${testimonial.customerName} (Designation: ${testimonial.designation})`,
                    testimonial.review,
                    '---'
                ].join('\n')
            }),
            '---'
        ].join('\n')
    },
    'team': (section: any) => {
        return [
            `### ${section.meta.title}`,
            ...section.contents.map((member: any) => {
                return [
                    `#### ${member.name} (Designation: ${member.designation})`,
                    member.description,
                    '---'
                ].join('\n')
            }),
            '---'
        ].join('\n')
    },
    'faq': (section: any) => {
        return [
            `### ${section.meta.title}`,
            ...section.contents.map((faq: any) => {
                return [
                    `#### ${faq.question}`,
                    faq.answer,
                    '---'
                ].join('\n')
            }),
            '---'
        ].join('\n')
    }
}

export async function getWebsiteData(siteId: string) {
    const db = getDb();
    const site = await db.collection('sites').findOne({ _id: ObjectId.createFromHexString(siteId) });

    if (!site) {
        return 'No data found for this website';
    }

    const mainBranch = site?.site?.branches[0] || null;

    let branchInfo = [];

    if (mainBranch) {
        branchInfo.push('- Email Address: ' + mainBranch.meta?.contact?.email || 'N/A');
        branchInfo.push('- Phone Number: ' + mainBranch.meta?.contact?.phone || 'N/A');
        branchInfo.push('- Address Line 1: ' + mainBranch.meta?.address?.addressLine1 || 'N/A');
        branchInfo.push('- City: ' + mainBranch.meta?.address?.city || 'N/A');
        branchInfo.push('- State: ' + mainBranch.meta?.address?.state || 'N/A');
        branchInfo.push('- Pin: ' + mainBranch.meta?.address?.pin || 'N/A');
        branchInfo.push('## Working Hours:');
        branchInfo.push('> This branch operates on the following timezone: ' + mainBranch.meta?.timezone || 'N/A');
        branchInfo.push(mainBranch.meta.workingHours.map((workingHourItem: any) => {
            return `- ${workingHourItem.day}: ${workingHourItem.enabled ? 'Open' : 'Closed'}` + (workingHourItem.enabled ? ` from ${workingHourItem.startTime} to ${workingHourItem.endTime}` : '');
        }).join('\n'));
    }

    const nowInTimezone = moment().tz(mainBranch?.meta?.timezone || 'Asia/Kolkata').format('DD MMM YYYY, dddd h:mm A');

    const data = [
        `Current Date and Time: ${nowInTimezone} (in ${mainBranch?.meta?.timezone || 'Asia/Kolkata'} timezone)`,
        '# Basic Details: ',
        '- Business Name: ' + site.meta?.businessName,
        '- Category: ' + site.meta?.businessCategory,
        ...branchInfo,
        '# Business Summary',
        site.businessSummary,
        ...site.site.contents.map((page: any) => {
            return [
                `## ${page.meta.title}`,
                ...(page.contents.map((section: any) => {
                    const extractor = dataExtractors[section.type];
                    let result = '';

                    if (extractor) {
                        result = extractor(section);
                    }

                    return result;
                }).filter(Boolean)),
                '---'
            ].join('\n');
        })
    ]

    if (site?.extraAiInfo) {
        data.push(...[
            '# Extra Information about the business (not available in the website, but made available for AI to refer)',
            site.extraAiInfo
        ]);
    }

    return data.join('\n');
}
