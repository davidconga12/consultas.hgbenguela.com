<?php

use Illuminate\Support\Facades\Schedule;

// A segunda vez é só para os que falharam na primeira
Schedule::command('lembretes')->twiceDaily(10, 16);
