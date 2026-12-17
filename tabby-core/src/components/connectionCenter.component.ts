import { Component, HostBinding } from '@angular/core'
import { TranslateService } from '@ngx-translate/core'
import { NgbModal } from '@ng-bootstrap/ng-bootstrap'
import deepClone from 'clone-deep'

import { AppService } from '../services/app.service'
import { ConfigService } from '../services/config.service'
import { NotificationsService } from '../services/notifications.service'
import { ProfilesService } from '../services/profiles.service'
import { BaseComponent } from './base.component'
import { BaseTabComponent } from './baseTab.component'
import { PartialProfile, Profile } from '../api/profileProvider'

interface ConnectionGroup {
    id: string
    name: string
    profiles: PartialProfile<Profile>[]
}

/**
 * Left-hand quick launcher rail and SSH connection center sidebar.
 * @hidden
 */
@Component({
    selector: 'app-connection-center',
    templateUrl: './connectionCenter.component.pug',
    styleUrls: ['./connectionCenter.component.scss'],
})
export class ConnectionCenterComponent extends BaseComponent {
    @HostBinding('class.open') isOpen = false
    pinned = window.localStorage.tabbyConnectionCenterPinned === 'true'

    filter = ''
    profiles: PartialProfile<Profile>[] = []
    groups: ConnectionGroup[] = []
    collapsedGroups: Record<string, boolean> = {}
    sessionsByProfile: Record<string, BaseTabComponent[]|undefined> = {}

    constructor (
        private app: AppService,
        private config: ConfigService,
        private profilesService: ProfilesService,
        private translate: TranslateService,
        private notifications: NotificationsService,
        private ngbModal: NgbModal,
    ) {
        super()
        try {
            this.collapsedGroups = JSON.parse(window.localStorage.tabbyConnectionCenterCollapsed ?? '{}')
        } catch {
            this.collapsedGroups = {}
        }
    }

    ngOnInit (): void {
        this.loadProfiles()
        this.refreshSessions()
        this.subscribeUntilDestroyed(this.config.changed$, () => {
            this.loadProfiles()
        })
        this.subscribeUntilDestroyed(this.app.tabsChanged$, () => {
            this.refreshSessions()
        })
        this.subscribeUntilDestroyed(this.app.activeTabChange$, () => {
            this.refreshSessions()
        })
    }

    open (): void {
        this.isOpen = true
        this.loadProfiles()
    }

    close (): void {
        this.isOpen = false
    }

    toggle (): void {
        if (this.isOpen) {
            this.close()
        } else {
            this.open()
        }
    }

    togglePin (): void {
        this.pinned = !this.pinned
        window.localStorage.tabbyConnectionCenterPinned = String(this.pinned)
    }

    private closeIfUnpinned (): void {
        if (!this.pinned) {
            this.isOpen = false
        }
    }

    get visibleGroups (): ConnectionGroup[] {
        const q = this.filter.trim().toLowerCase()
        if (!q) {
            return this.groups
        }
        const matches = p => {
            const host = (p.options as any)?.host ?? ''
            const user = (p.options as any)?.user ?? ''
            return (p.name + ' ' + user + ' ' + host + ' ' + (p.group ?? '')).toLowerCase().includes(q)
        }
        return this.groups
            .map(g => ({ ...g, profiles: g.profiles.filter(matches) }))
            .filter(g => g.profiles.length > 0)
    }

    get connectedProfileCount (): number {
        return this.profiles.filter(p => this.isProfileConnected(p)).length
    }

    async loadProfiles (): Promise<void> {
        try {
            let profiles = await this.profilesService.getProfiles()
            profiles = profiles.filter(p =>
                p.type === 'ssh' &&
                !p.isTemplate &&
                p.id &&
                !this.config.store.profileBlacklist.includes(p.id),
            )

            const configuredGroups: string[] = (this.config.store.groups ?? []).map(g => g.id)
            const buckets = new Map<string, ConnectionGroup>()
            for (const profile of profiles) {
                const groupId = profile.group ?? ''
                if (!buckets.has(groupId)) {
                    buckets.set(groupId, {
                        id: groupId,
                        name: groupId
                            ? this.profilesService.resolveProfileGroupName(groupId)
                            : this.translate.instant('Ungrouped'),
                        profiles: [],
                    })
                }
                buckets.get(groupId)!.profiles.push(profile)
            }
            this.groups = Array.from(buckets.values()).sort((a, b) => {
                if (!a.id) { return 1 }
                if (!b.id) { return -1 }
                const ai = configuredGroups.indexOf(a.id)
                const bi = configuredGroups.indexOf(b.id)
                if (ai >= 0 && bi >= 0) {
                    return ai - bi
                }
                if (ai >= 0) { return -1 }
                if (bi >= 0) { return 1 }
                return a.name.localeCompare(b.name)
            })
            this.profiles = profiles
            this.refreshSessions()
        } catch (error) {
            console.error('Could not load SSH profiles', error)
        }
    }

    private refreshSessions (): void {
        const map: Record<string, BaseTabComponent[]|undefined> = {}
        for (const topTab of this.app.tabs) {
            const tabs: BaseTabComponent[] = (topTab as any).getAllTabs?.() ?? [topTab]
            for (const tab of tabs) {
                const profile = (tab as any).profile
                if (profile?.type === 'ssh' && profile.id) {
                    const existing = map[profile.id]
                    if (existing) {
                        existing.push(tab)
                    } else {
                        map[profile.id] = [tab]
                    }
                }
            }
        }
        this.sessionsByProfile = map
    }

    sessionCount (profile: PartialProfile<Profile>): number {
        const sessions = profile.id ? this.sessionsByProfile[profile.id] : undefined
        return sessions ? sessions.length : 0
    }

    isProfileConnected (profile: PartialProfile<Profile>): boolean {
        const sessions = profile.id ? this.sessionsByProfile[profile.id] ?? [] : []
        return sessions.some(tab => {
            const anyTab = tab as any
            return anyTab.session?.open === true || anyTab.sshSession?.open === true
        })
    }

    profileAddress (profile: PartialProfile<Profile>): string {
        const options = profile.options as any ?? {}
        const user = options.user ?? ''
        const host = options.host ?? ''
        const port = options.port ?? 22
        return `${user}@${host}:${port}`
    }

    isGroupCollapsed (group: ConnectionGroup): boolean {
        return !!this.collapsedGroups[group.id || 'ungrouped']
    }

    toggleGroup (group: ConnectionGroup): void {
        const key = group.id || 'ungrouped'
        this.collapsedGroups[key] = !this.collapsedGroups[key]
        window.localStorage.tabbyConnectionCenterCollapsed = JSON.stringify(this.collapsedGroups)
    }

    private topLevelFor (tab: BaseTabComponent): BaseTabComponent {
        return this.app.tabs.find(t =>
            t === tab || ((t as any).getAllTabs?.() as BaseTabComponent[] | undefined)?.includes(tab),
        ) ?? tab
    }

    private selectSession (tab: BaseTabComponent): void {
        this.app.selectTab(this.topLevelFor(tab))
    }

    openProfile (profile: PartialProfile<Profile>): void {
        const sessions = profile.id ? this.sessionsByProfile[profile.id] ?? [] : []
        if (sessions.length) {
            this.selectSession(sessions[sessions.length - 1])
            this.closeIfUnpinned()
        } else {
            this.newSession(profile)
        }
    }

    async newSession (profile: PartialProfile<Profile>, event?: Event): Promise<void> {
        event?.stopPropagation()
        try {
            await this.profilesService.launchProfile(profile)
            this.closeIfUnpinned()
        } catch (error) {
            console.error('Could not open SSH session', error)
            this.notifications.error(`Could not open ${profile.name}: ${ConnectionCenterComponent.errorMessage(error)}`)
        }
    }

    async openSftp (profile: PartialProfile<Profile>, event?: Event): Promise<void> {
        event?.stopPropagation()
        try {
            const sessions = profile.id ? this.sessionsByProfile[profile.id] ?? [] : []
            if (sessions.length) {
                const tab = sessions[sessions.length - 1] as any
                this.selectSession(tab)
                if (typeof tab.openSFTP === 'function') {
                    await tab.openSFTP()
                }
            } else {
                const params = await this.profilesService.newTabParametersForProfile(profile)
                if (!params) {
                    return
                }
                params.inputs = { ...(params.inputs ?? {}), openSftpOnConnect: true }
                // The session may still be connecting; SSHTabComponent picks up
                // openSftpOnConnect once the shell is ready.
                this.app.openNewTab(params)
            }
            this.closeIfUnpinned()
        } catch (error) {
            console.error('Could not open SFTP', error)
            this.notifications.error(`Could not open SFTP for ${profile.name}: ${ConnectionCenterComponent.errorMessage(error)}`)
        }
    }

    private async openEditModal (profile: PartialProfile<Profile>): Promise<PartialProfile<Profile>|null> {
        let EditProfileModalComponent: any = null
        try {
            ({ EditProfileModalComponent } = window['nodeRequire']('tabby-settings'))
        } catch {
            this.notifications.error('Could not open the profile editor')
            return null
        }
        const provider = this.profilesService.providerForProfile(profile)
        if (!provider) {
            return null
        }
        const modal = this.ngbModal.open(EditProfileModalComponent, { size: 'lg' })
        modal.componentInstance.partialProfile = deepClone(profile)
        modal.componentInstance.profileProvider = provider
        const result = await modal.result.catch(() => null)
        if (!result) {
            return null
        }
        result.type = provider.id
        return result
    }

    async editProfile (profile: PartialProfile<Profile>, event?: Event): Promise<void> {
        event?.stopPropagation()
        if (profile.isBuiltin) {
            return
        }
        const result = await this.openEditModal(profile)
        if (!result) {
            return
        }
        await this.profilesService.writeProfile(result)
        await this.config.save()
        await this.loadProfiles()
    }

    async newConnection (): Promise<void> {
        const profiles = await this.profilesService.getProfiles()
        let base = profiles.find(p => p.type === 'ssh' && p.isTemplate)
        if (!base) {
            base = {
                id: '',
                type: 'ssh',
                name: '',
                group: '',
                options: {},
                icon: '',
                color: '',
                disableDynamicTitle: false,
                weight: 0,
                isBuiltin: false,
                isTemplate: false,
                behaviorOnSessionEnd: 'auto',
            } as any
        }
        const baseProfile: PartialProfile<Profile> = deepClone(base) as any
        delete baseProfile.id
        baseProfile.name = ''
        baseProfile.isBuiltin = false
        baseProfile.isTemplate = false
        const result = await this.openEditModal(baseProfile)
        if (!result) {
            return
        }
        if (!result.name) {
            const fullProfile = this.profilesService.getConfigProxyForProfile(result)
            result.name = this.profilesService.providerForProfile(result)?.getSuggestedName(fullProfile) ?? 'SSH connection'
        }
        await this.profilesService.newProfile(result)
        await this.config.save()
        await this.loadProfiles()
    }

    async launchLocalShell (shellType: 'cmd'|'powershell'): Promise<void> {
        try {
            const profiles = await this.profilesService.getProfiles()
            const local = profiles.filter(p =>
                p.type === 'local' &&
                !p.isTemplate &&
                p.id &&
                !this.config.store.profileBlacklist.includes(p.id),
            )
            const byType = local.filter(p => ((p.options as any)?.shellType ?? '').toLowerCase() === shellType)
            const pool = byType.length ? byType : local
            const builtins = pool.filter(p => p.isBuiltin)
            let profile: PartialProfile<Profile>|undefined = undefined
            if (shellType === 'cmd') {
                profile = builtins.find(p => /clink/i.test(p.name))
            } else {
                profile = builtins.find(p => p.name.toLowerCase() === 'powershell') ??
                    builtins.find(p => !/core/i.test(p.name))
            }
            if (!profile && builtins.length) {
                profile = builtins[0]
            }
            if (!profile && pool.length) {
                profile = pool[0]
            }
            if (!profile) {
                this.notifications.error(`No ${shellType === 'cmd' ? 'CMD' : 'PowerShell'} profile found`)
                return
            }
            await this.profilesService.launchProfile(profile)
            this.closeIfUnpinned()
        } catch (error) {
            console.error('Could not launch local shell', error)
            this.notifications.error(`Could not launch ${shellType === 'cmd' ? 'CMD' : 'PowerShell'}`)
        }
    }

    private static errorMessage (error: unknown): string {
        return error instanceof Error ? error.message : String(error)
    }

    openProfilesSettings (): void {
        this.openSettings('profiles')
    }

    openSettings (activeTab?: string): void {
        try {
            const { SettingsTabComponent } = window['nodeRequire']('tabby-settings')
            this.app.openNewTabRaw({
                type: SettingsTabComponent,
                inputs: activeTab ? { activeTab } : {},
            })
        } catch (error) {
            console.warn('Could not open settings', error)
        }
    }
}
