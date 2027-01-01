import { useState } from 'react'
import { Award, KeyRound, Save, User as UserIcon } from 'lucide-react'
import authApi from '../services/authApi.js'
import fileApi from '../services/fileApi.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useToast } from '../components/Toast.jsx'
import PageHeader from '../components/PageHeader.jsx'
import Card from '../components/Card.jsx'
import Input from '../components/Input.jsx'
import Textarea from '../components/Textarea.jsx'
import Button from '../components/Button.jsx'
import Badge from '../components/Badge.jsx'
import FileUpload from '../components/FileUpload.jsx'

function ProfilePage() {
  const { user, setUser } = useAuth()
  const toast = useToast()

  const [profile, setProfile] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    gender: user?.gender || '',
    date_of_birth: user?.date_of_birth || '',
    address_text: user?.address_text || '',
    photo_file_id: user?.photo_file_id || null,
  })
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' })
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')

  async function handleSaveProfile(event) {
    event.preventDefault()
    setProfileError('')
    setSavingProfile(true)
    try {
      const res = await authApi.updateProfile(profile)
      if (res?.data?.user) setUser(res.data.user)
      toast.success('Profile updated successfully.')
    } catch (err) {
      setProfileError(err?.message || 'Failed to update profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handlePhotoUpload(file) {
    setUploadingPhoto(true)
    try {
      const res = await fileApi.upload(file, { folder: 'profiles', category: 'profile_photo' })
      const fileId = res?.data?.file_id
      if (fileId) {
        const nextProfile = { ...profile, photo_file_id: fileId }
        setProfile(nextProfile)
        const updated = await authApi.updateProfile(nextProfile)
        if (updated?.data?.user) setUser(updated.data.user)
        toast.success('Profile photo uploaded.')
      }
    } finally {
      setUploadingPhoto(false)
    }
  }

  async function handlePasswordChange(event) {
    event.preventDefault()
    setPasswordError('')
    setSavingPassword(true)
    try {
      await authApi.changePassword(passwords)
      setPasswords({ currentPassword: '', newPassword: '' })
      toast.success('Password changed successfully.')
    } catch (err) {
      setPasswordError(err?.message || 'Failed to change password.')
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Account"
        title="My Profile"
        description="Manage your system identity, contact details, profile photo, and password."
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-semibold text-ink">
            <UserIcon size={18} className="text-brand-400" />
            Profile details
          </h2>
          <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
            {profileError && (
              <p role="alert" className="rounded-sm border border-danger/35 bg-danger/10 px-3 py-2 text-xs text-danger">
                {profileError}
              </p>
            )}
            <Input
              id="profile-email"
              label="Account email"
              value={user?.email || ''}
              disabled
              description="Email is normalized and used as your login identifier."
            />
            <Input
              id="profile-name"
              label="Full name"
              required
              value={profile.full_name}
              onChange={(e) => setProfile((p) => ({ ...p, full_name: e.target.value }))}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="profile-phone"
                label="Phone"
                value={profile.phone}
                onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
              />
              <Input
                id="profile-dob"
                label="Date of birth"
                type="date"
                value={profile.date_of_birth}
                onChange={(e) => setProfile((p) => ({ ...p, date_of_birth: e.target.value }))}
              />
            </div>
            <Input
              id="profile-gender"
              label="Gender"
              value={profile.gender}
              onChange={(e) => setProfile((p) => ({ ...p, gender: e.target.value }))}
            />
            <Textarea
              id="profile-address"
              label="Address"
              value={profile.address_text}
              onChange={(e) => setProfile((p) => ({ ...p, address_text: e.target.value }))}
            />
            <div className="flex justify-end">
              <Button type="submit" loading={savingProfile}>
                <Save size={15} />
                Save profile
              </Button>
            </div>
          </form>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <h2 className="mb-3 flex items-center gap-2 font-display text-base font-semibold text-ink">
              <Award size={17} className="text-brand-400" />
              Identity & Access
            </h2>
            <div className="flex flex-col gap-3 text-sm">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-faint">Member status</p>
                <p className="mt-1 text-ink">
                  {user?.member
                    ? `${user.member.member_name} (${user.member.member_code})`
                    : 'Not linked to an official core_members record'}
                </p>
              </div>
              <div>
                <p className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-faint">Assigned roles</p>
                <div className="flex flex-wrap gap-1.5">
                  {user?.roles?.length ? (
                    user.roles.map((r) => <Badge key={r} variant="success">{r}</Badge>)
                  ) : (
                    <Badge variant="neutral">No elevated roles</Badge>
                  )}
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <h2 className="mb-3 font-display text-base font-semibold text-ink">Profile photo</h2>
            <FileUpload
              accept="image/png,image/jpeg,image/webp"
              maxSizeMb={5}
              uploading={uploadingPhoto}
              onUpload={handlePhotoUpload}
              label="Upload profile photo"
              description={profile.photo_file_id ? `Current file ID: #${profile.photo_file_id}` : 'PNG, JPEG, or WebP up to 5 MB'}
            />
          </Card>

          <Card>
            <h2 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-ink">
              <KeyRound size={17} className="text-brand-400" />
              Change password
            </h2>
            <form onSubmit={handlePasswordChange} className="flex flex-col gap-3">
              {passwordError && (
                <p role="alert" className="text-xs text-danger">
                  {passwordError}
                </p>
              )}
              <Input
                id="pw-current"
                label="Current password"
                type="password"
                required
                value={passwords.currentPassword}
                onChange={(e) => setPasswords((p) => ({ ...p, currentPassword: e.target.value }))}
              />
              <Input
                id="pw-new"
                label="New password"
                type="password"
                required
                description="Minimum 8 characters."
                value={passwords.newPassword}
                onChange={(e) => setPasswords((p) => ({ ...p, newPassword: e.target.value }))}
              />
              <Button type="submit" variant="secondary" loading={savingPassword}>
                Update password
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  )
}

export default ProfilePage
