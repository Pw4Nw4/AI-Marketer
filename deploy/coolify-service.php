<?php
// Create or update the f09reach compose service in Coolify, the way Coolify's own API controller does.
// Reads /tmp/f09reach-compose.yaml and, on first run, /tmp/f09reach.env inside the coolify container.
use App\Actions\Service\StartService;
use App\Models\Project;
use App\Models\Server;
use App\Models\Service;
use App\Models\StandaloneDocker;
use Illuminate\Support\Facades\DB;

$server = Server::find(0);
$dest = StandaloneDocker::find(0);
$environment = Project::where('name', 'F09 Internal')->firstOrFail()->environments()->firstOrFail();
$raw = file_get_contents('/tmp/f09reach-compose.yaml');
validateDockerComposeForInjection($raw);

$service = Service::where('name', 'f09reach')->first();
$isNew = ! $service;
if ($isNew) {
    $service = new Service;
    $service->name = 'f09reach';
    $service->description = 'F09 Reach: AI lead finding and email drafts (sending off)';
    $service->docker_compose_raw = $raw;
    $service->environment_id = $environment->id;
    $service->server_id = $server->id;
    $service->destination_id = $dest->id;
    $service->destination_type = $dest->getMorphClass();
    $service->connect_to_docker_network = false;
    DB::transaction(function () use ($service) {
        $service->save();
        $service->parse(isNew: true);
    });
    foreach (file('/tmp/f09reach.env', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        [$k, $v] = explode('=', $line, 2);
        $var = $service->environment_variables()->where('key', $k)->first();
        if ($var) {
            $var->value = $v;
            $var->save();
        }
    }
} else {
    $service->docker_compose_raw = $raw;
    $service->save();
}
foreach ($service->applications()->get() as $app) {
    $app->fqdn = $app->name === 'gateway' ? 'https://__HOST__:8080' : null;
    $app->save();
}
$service->parse();
echo 'OUT '.($isNew ? 'created' : 'updated').' uuid='.$service->uuid.PHP_EOL;
echo 'OUT apps='.json_encode($service->applications()->get()->map(fn ($a) => [$a->name, $a->fqdn])).' databases='.json_encode($service->databases()->pluck('name')).PHP_EOL;
echo 'OUT env set='.json_encode($service->environment_variables()->get()->map(fn ($v) => [$v->key, filled($v->value)])).PHP_EOL;
StartService::dispatch($service);
echo 'OUT start queued'.PHP_EOL;
