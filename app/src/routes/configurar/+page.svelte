<svelte:head><title>Configurar · Pipeline A29</title></svelte:head>

<main class="state-page" style="height:auto;min-height:100vh">
	<section class="state-card">
		<img src="/marca/AL-Whitea29.png" alt="Acts 29 América Latina" style="height:40px;width:auto;align-self:flex-start" />
		<div class="eyebrow">Primer arranque</div>
		<h1 class="bebas">Falta conectar con Supabase</h1>
		<p>La app no encuentra las llaves de conexión. Se cargan una sola vez, en un archivo privado que nunca se sube a GitHub.</p>
		<ol>
			<li>En la carpeta <code>app</code>, copia <code>.env.example</code> y nómbralo <code>.env</code>.</li>
			<li>En Supabase, proyecto <b>pipeline-acts29</b> → <b>Project Settings → API Keys</b>: copia la <b>Project URL</b> y la <b>Publishable key</b>.</li>
			<li>Pega cada una después del <code>=</code> que corresponde y guarda.</li>
			<li>Reinicia la vista previa.</li>
		</ol>
		<p>La <b>secret key</b> (o <i>service_role</i>) no va en este archivo: la app no la necesita.</p>
	</section>
</main>
