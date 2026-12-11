import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/currency_toggle.dart';
import '../auth/providers/auth_provider.dart';
import '../explore/providers/explore_provider.dart';
import '../vehicles/providers/vehicles_provider.dart';

class AccountScreen extends ConsumerWidget {
  const AccountScreen({super.key});

  Future<void> _openEditProfile(BuildContext context, WidgetRef ref) async {
    final user = ref.read(authProvider).user;
    if (user == null) return;

    final nameCtrl = TextEditingController(text: user.displayName ?? '');
    final phoneCtrl = TextEditingController(text: user.phone ?? '');

    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: ParkSpotColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          20,
          20,
          MediaQuery.of(ctx).viewInsets.bottom + 24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Edit Profile',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: nameCtrl,
              decoration: const InputDecoration(labelText: 'Display name'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: phoneCtrl,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Phone number'),
            ),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Save Changes'),
            ),
          ],
        ),
      ),
    );

    if (saved == true && context.mounted) {
      try {
        await ref.read(authProvider.notifier).updateProfile(
              displayName: nameCtrl.text,
              phone: phoneCtrl.text,
            );
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Profile updated.')),
          );
        }
      } on ApiException catch (e) {
        if (context.mounted) {
          ScaffoldMessenger.of(context)
              .showSnackBar(SnackBar(content: Text(e.message)));
        }
      }
    }
    nameCtrl.dispose();
    phoneCtrl.dispose();
  }

  Future<void> _openAddVehicle(BuildContext context, WidgetRef ref) async {
    final formKey = GlobalKey<FormState>();
    final nickCtrl = TextEditingController();
    final plateCtrl = TextEditingController();
    var vehicleType = 'sedan';
    var isDefault = true;

    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: ParkSpotColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.fromLTRB(
            20,
            20,
            20,
            MediaQuery.of(ctx).viewInsets.bottom + 24,
          ),
          child: Form(
            key: formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Add Vehicle',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: nickCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Vehicle nickname',
                    hintText: 'e.g. Toyota Camry',
                  ),
                  validator: (v) =>
                      (v ?? '').trim().isEmpty ? 'Nickname is required.' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: plateCtrl,
                  textCapitalization: TextCapitalization.characters,
                  decoration: const InputDecoration(
                    labelText: 'Plate number',
                    hintText: 'e.g. LND-482-KD',
                  ),
                  validator: (v) => (v ?? '').trim().isEmpty
                      ? 'Plate number is required.'
                      : null,
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  children: ['sedan', 'suv', 'ev', 'van', 'motorcycle']
                      .map((type) {
                    final active = vehicleType == type;
                    return ChoiceChip(
                      label: Text(type.toUpperCase()),
                      selected: active,
                      onSelected: (_) => setModalState(() => vehicleType = type),
                      selectedColor: ParkSpotColors.primary,
                      labelStyle: TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w700,
                        color: active ? Colors.white : ParkSpotColors.onSurface,
                      ),
                    );
                  }).toList(),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text(
                    'Set as default vehicle',
                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                  ),
                  value: isDefault,
                  onChanged: (v) => setModalState(() => isDefault = v),
                ),
                const SizedBox(height: 10),
                ElevatedButton(
                  onPressed: () {
                    if (formKey.currentState?.validate() ?? false) {
                      Navigator.pop(ctx, true);
                    }
                  },
                  child: const Text('Save Vehicle'),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    if (saved == true && context.mounted) {
      try {
        await ref.read(vehiclesProvider.notifier).addVehicle(
              nickname: nickCtrl.text,
              plateNumber: plateCtrl.text,
              vehicleType: vehicleType,
              isDefault: isDefault,
            );
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Vehicle saved.')),
          );
        }
      } on ApiException catch (e) {
        if (context.mounted) {
          ScaffoldMessenger.of(context)
              .showSnackBar(SnackBar(content: Text(e.message)));
        }
      }
    }
    nickCtrl.dispose();
    plateCtrl.dispose();
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(authProvider);
    final vehiclesState = ref.watch(vehiclesProvider);
    final savedPlaces = ref.watch(exploreProvider.select((s) => s.savedPlaces));

    return Scaffold(
      backgroundColor: ParkSpotColors.surface,
      appBar: AppBar(
        title: const Text('Account'),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: 12),
            child: Center(child: CurrencyToggle()),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          if (auth.isAuthenticated) {
            await Future.wait([
              ref.read(authProvider.notifier).refreshMe(),
              ref.read(vehiclesProvider.notifier).refresh(),
              ref.read(exploreProvider.notifier).refreshSavedPlaces(),
            ]);
          }
        },
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
          children: [
            if (!auth.isAuthenticated || auth.user == null) ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Sign in to ParkSpot',
                        style: TextStyle(
                          fontSize: 19,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Manage your vehicles, saved places, preferred currency, and verified QR passes.',
                        style: TextStyle(
                          fontSize: 13.5,
                          color: ParkSpotColors.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: 16),
                      ElevatedButton(
                        onPressed: () => context.go('/login'),
                        child: const Text('Log in'),
                      ),
                      const SizedBox(height: 10),
                      OutlinedButton(
                        onPressed: () => context.go('/signup'),
                        child: const Text('Create Account'),
                      ),
                    ],
                  ),
                ),
              ),
            ] else ...[
              // 1. Profile Card
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    children: [
                      CircleAvatar(
                        radius: 26,
                        backgroundColor: ParkSpotColors.primary,
                        child: Text(
                          (auth.user!.displayName?.isNotEmpty == true
                                  ? auth.user!.displayName![0]
                                  : (auth.user!.email?[0] ?? 'P'))
                              .toUpperCase(),
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              auth.user!.displayName?.isNotEmpty == true
                                  ? auth.user!.displayName!
                                  : (auth.user!.email ?? 'ParkSpot Driver'),
                              style: const TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            if (auth.user!.email != null)
                              Text(
                                auth.user!.email!,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: ParkSpotColors.onSurfaceVariant,
                                ),
                              ),
                            if (auth.user!.phone != null &&
                                auth.user!.phone!.isNotEmpty)
                              Text(
                                auth.user!.phone!,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: ParkSpotColors.onSurfaceVariant,
                                ),
                              ),
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: 'Edit profile',
                        icon: const Icon(Icons.edit_outlined),
                        onPressed: () => _openEditProfile(context, ref),
                      ),
                    ],
                  ),
                ),
              ),

              // 2. My Vehicles
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'My Vehicles',
                    style: TextStyle(fontSize: 16.5, fontWeight: FontWeight.w800),
                  ),
                  TextButton.icon(
                    onPressed: () => _openAddVehicle(context, ref),
                    icon: const Icon(Icons.add_rounded, size: 18),
                    label: const Text('Add vehicle'),
                  ),
                ],
              ),
              if (vehiclesState.loading && vehiclesState.vehicles.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(16),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (vehiclesState.vehicles.isEmpty)
                const Card(
                  child: Padding(
                    padding: EdgeInsets.all(16),
                    child: Text(
                      'No vehicles saved yet. Add your car plate for faster reservations.',
                      style: TextStyle(
                        fontSize: 13,
                        color: ParkSpotColors.onSurfaceVariant,
                      ),
                    ),
                  ),
                )
              else
                ...vehiclesState.vehicles.map(
                  (v) => Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      leading: CircleAvatar(
                        backgroundColor: v.isDefault
                            ? ParkSpotColors.primaryFixed
                            : ParkSpotColors.surfaceContainerLow,
                        child: Icon(
                          v.vehicleType == 'ev'
                              ? Icons.electric_car_rounded
                              : Icons.directions_car_rounded,
                          color: ParkSpotColors.primary,
                        ),
                      ),
                      title: Row(
                        children: [
                          Flexible(
                            child: Text(
                              v.nickname,
                              style:
                                  const TextStyle(fontWeight: FontWeight.w700),
                            ),
                          ),
                          if (v.isDefault) ...[
                            const SizedBox(width: 6),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 7,
                                vertical: 2,
                              ),
                              decoration: BoxDecoration(
                                color: ParkSpotColors.secondaryContainer
                                    .withAlpha(90),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: const Text(
                                'DEFAULT',
                                style: TextStyle(
                                  fontSize: 9.5,
                                  fontWeight: FontWeight.w800,
                                  color: ParkSpotColors.secondary,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                      subtitle: Text(
                        '${v.plateNumber}  •  ${v.vehicleType.toUpperCase()}',
                      ),
                      trailing: PopupMenuButton<String>(
                        onSelected: (action) async {
                          if (action == 'default') {
                            await ref
                                .read(vehiclesProvider.notifier)
                                .setDefault(v.id);
                          } else if (action == 'delete') {
                            await ref
                                .read(vehiclesProvider.notifier)
                                .deleteVehicle(v.id);
                          }
                        },
                        itemBuilder: (_) => [
                          if (!v.isDefault)
                            const PopupMenuItem(
                              value: 'default',
                              child: Text('Set as default'),
                            ),
                          const PopupMenuItem(
                            value: 'delete',
                            child: Text('Remove vehicle'),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

              // 3. Saved Places
              const SizedBox(height: 16),
              const Text(
                'Saved Places',
                style: TextStyle(fontSize: 16.5, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 6),
              if (savedPlaces.isEmpty)
                const Card(
                  child: Padding(
                    padding: EdgeInsets.all(16),
                    child: Text(
                      'No saved places yet. Save locations from the Explore map search sheet.',
                      style: TextStyle(
                        fontSize: 13,
                        color: ParkSpotColors.onSurfaceVariant,
                      ),
                    ),
                  ),
                )
              else
                ...savedPlaces.map(
                  (p) => Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      leading: const Icon(
                        Icons.bookmark_rounded,
                        color: ParkSpotColors.primary,
                      ),
                      title: Text(
                        p.label,
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      onTap: () {
                        ref
                            .read(exploreProvider.notifier)
                            .loadForLocation(p.location, label: p.label);
                        context.go('/explore');
                      },
                      trailing: IconButton(
                        icon: const Icon(
                          Icons.delete_outline_rounded,
                          size: 18,
                        ),
                        onPressed: () => ref
                            .read(exploreProvider.notifier)
                            .deleteSavedPlace(p.id),
                      ),
                    ),
                  ),
                ),

              // 4. Linked Sign-In Methods
              if (auth.identities.isNotEmpty) ...[
                const SizedBox(height: 16),
                const Text(
                  'Linked Sign-In Methods',
                  style: TextStyle(fontSize: 16.5, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: auth.identities
                      .map(
                        (id) => Chip(
                          avatar: const Icon(Icons.verified_user_outlined,
                              size: 16),
                          label: Text(id.provider.toUpperCase()),
                        ),
                      )
                      .toList(),
                ),
              ],

              const SizedBox(height: 18),
              OutlinedButton.icon(
                onPressed: () => ref.read(authProvider.notifier).logout(),
                icon: const Icon(Icons.logout_rounded),
                label: const Text('Sign out'),
              ),
            ],
            const SizedBox(height: 12),
            Card(
              child: ListTile(
                leading: const Icon(
                  Icons.radar_rounded,
                  color: ParkSpotColors.primary,
                ),
                title: const Text(
                  'Replay Aerial Onboarding',
                  style: TextStyle(fontWeight: FontWeight.w600),
                ),
                trailing: const Icon(Icons.chevron_right_rounded),
                onTap: () => context.go('/onboarding'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
